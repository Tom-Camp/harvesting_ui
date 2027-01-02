"""Seed the CI database with the user and data the Playwright specs log in as and browse.

Run from the API checkout, after `alembic upgrade head`, with the API's env vars set:

    PYTHONPATH=. uv run --no-dev python ../.github/scripts/seed_e2e.py

Registration is invite-only, so the specs' user (TEST_EMAIL / TEST_PASSWORD) is created here
directly. The garden and plants give the dashboard and plant specs something to open (they skip
themselves when there is none). Care info is filled in so no spec calls the Anthropic API.

When E2E_INVITE_EMAIL and E2E_INVITE_TOKEN are set, a site invitation with that token is created
too, so the register spec can sign up through a real invite. Invitations are single-use, so that
spec only passes once per database.

When E2E_MEMBER_EMAIL, E2E_MEMBER_PASSWORD and E2E_GARDEN_INVITE_TOKEN are set, a second user is
created with a pending invitation to the garden, for the garden invite spec. It is a separate user so
that the main one keeps a single garden: the other specs open whichever is listed first.

When E2E_FIXTURE_PASSWORD and E2E_FIXTURE_TOKEN are set, the accounts and tokens for the access-control
and token specs are created too (see seed_access_fixtures). tests/helpers/fixtures.ts derives the same
emails and tokens, so keep the two in step.

This only uses API code that exists on both its main and develop branches.
"""

import asyncio
import os
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

import app.models  # noqa: F401  (registers every table on SQLModel.metadata)
from app.db import engine
from app.models.garden import GardenNote
from app.models.garden_member import GardenInvitation
from app.models.password_reset import PasswordResetToken
from app.models.plant import CareInfo, Harvest, Plant, PlantType, UnitType
from app.models.site_invitation import SiteInvitation
from app.models.user import User, UserRole, UserStatus
from app.schemas.garden import GardenCreate
from app.schemas.user import UserCreate
from app.services.garden import create_garden
from app.services.user import create_user


# One set of single-use fixtures per attempt at a spec: the first run plus `retries` in playwright.config.ts.
ATTEMPTS = 3


async def seed_access_fixtures(session: AsyncSession, test_user: User, password: str, token: str) -> None:
    """Create an admin, a garden the test user can't see, and single-use accounts and tokens."""

    async def add_user(name: str) -> User:
        return await create_user(
            session,
            UserCreate(
                email=f"e2e-{name}@example.com",
                password=password,
                username=f"e2e-{name}",
                first_name="E2E",
                last_name=name,
            ),
            initial_status=UserStatus.ACTIVE,
        )

    now = datetime.now(UTC)
    tomorrow = now + timedelta(days=1)

    admin = await add_user("admin")
    admin.role = UserRole.ADMIN
    session.add(admin)

    owner = await add_user("owner")
    garden = await create_garden(
        session,
        owner.id,
        GardenCreate(name="E2E Private Garden", location="Portland, OR", description="Private description."),
    )
    session.add(GardenNote(garden_id=garden.id, note="Private garden note"))
    session.add(
        Plant(
            garden_id=garden.id,
            plant_type=PlantType.VEGETABLE,
            species="Private Pumpkin",
            plot="Bed 1",
            planted_date=now - timedelta(days=30),
            harvest_unit=UnitType.POUND,
        )
    )

    # Spent tokens. Specs only see them rejected, so every attempt can share them.
    session.add(
        GardenInvitation(
            garden_id=garden.id,
            invited_email=test_user.email,
            invited_by_user_id=owner.id,
            token=f"{token}-used",
            expires_at=tomorrow,
            accepted_at=now,
        )
    )
    session.add(
        PasswordResetToken(user_id=owner.id, token=f"{token}-expired", expires_at=now - timedelta(hours=1))
    )

    for attempt in range(ATTEMPTS):
        await add_user(f"delete-{attempt}")

        reset_user = await add_user(f"reset-{attempt}")
        session.add(
            PasswordResetToken(user_id=reset_user.id, token=f"{token}-reset-{attempt}", expires_at=tomorrow)
        )

        invitee = await add_user(f"accept-{attempt}")
        session.add(
            GardenInvitation(
                garden_id=garden.id,
                # Login accepts pending invitations whose email matches exactly; accepting by token ignores
                # case. Upper case keeps this one pending until the spec clicks Accept.
                invited_email=invitee.email.upper(),
                invited_by_user_id=owner.id,
                token=f"{token}-accept-{attempt}",
                expires_at=tomorrow,
            )
        )


async def seed() -> None:
    async with AsyncSession(engine, expire_on_commit=False) as session:
        user = await create_user(
            session,
            UserCreate(
                email=os.environ["TEST_EMAIL"],
                password=os.environ["TEST_PASSWORD"],
                username="testuser",
                first_name="Test",
                last_name="User",
            ),
            initial_status=UserStatus.ACTIVE,
        )
        garden = await create_garden(
            session,
            user.id,
            GardenCreate(name="CI Garden", location="Austin, TX", description="Seeded for e2e tests."),
        )

        planted = datetime.now(UTC) - timedelta(days=60)
        tomato = Plant(
            garden_id=garden.id,
            plant_type=PlantType.VEGETABLE,
            species="tomato",
            variety="Cherokee Purple",
            latin_name="Solanum lycopersicum",
            plot="Bed 1",
            planted_date=planted,
            harvest_unit=UnitType.POUND,
        )
        basil = Plant(
            garden_id=garden.id,
            plant_type=PlantType.HERB,
            species="basil",
            variety="Genovese",
            latin_name="Ocimum basilicum",
            plot="Herb spiral",
            planted_date=planted,
            harvest_unit=UnitType.BUNCHES,
        )
        session.add_all([tomato, basil])
        await session.flush()

        for plant in (tomato, basil):
            session.add(
                CareInfo(
                    plant_id=plant.id,
                    planting="Plant out after the last frost in full sun.",
                    care="Water deeply and evenly; mulch to hold moisture.",
                    harvesting="Pick regularly to keep the plant producing.",
                    summary="Seeded care info for CI.",
                    latin_name=plant.latin_name,
                )
            )
        session.add(Harvest(plant_id=tomato.id, amount=2, unit=UnitType.POUND))

        invite_email = os.environ.get("E2E_INVITE_EMAIL")
        invite_token = os.environ.get("E2E_INVITE_TOKEN")
        if invite_email and invite_token:
            session.add(
                SiteInvitation(
                    invited_email=invite_email,
                    invited_by_user_id=user.id,
                    token=invite_token,
                    expires_at=datetime.now(UTC) + timedelta(days=1),
                )
            )

        member_email = os.environ.get("E2E_MEMBER_EMAIL")
        member_password = os.environ.get("E2E_MEMBER_PASSWORD")
        garden_invite_token = os.environ.get("E2E_GARDEN_INVITE_TOKEN")
        if member_email and member_password and garden_invite_token:
            await create_user(
                session,
                UserCreate(
                    email=member_email,
                    password=member_password,
                    username="testmember",
                    first_name="Test",
                    last_name="Member",
                ),
                initial_status=UserStatus.ACTIVE,
            )
            session.add(
                GardenInvitation(
                    garden_id=garden.id,
                    invited_email=member_email,
                    invited_by_user_id=user.id,
                    token=garden_invite_token,
                    expires_at=datetime.now(UTC) + timedelta(days=1),
                )
            )

        fixture_password = os.environ.get("E2E_FIXTURE_PASSWORD")
        fixture_token = os.environ.get("E2E_FIXTURE_TOKEN")
        if fixture_password and fixture_token:
            await seed_access_fixtures(session, user, fixture_password, fixture_token)
        await session.commit()

    await engine.dispose()
    print(f"Seeded {os.environ['TEST_EMAIL']} with garden {garden.slug!r}")


if __name__ == "__main__":
    asyncio.run(seed())
