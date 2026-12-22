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

This only uses API code that exists on both its main and develop branches.
"""

import asyncio
import os
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

import app.models  # noqa: F401  (registers every table on SQLModel.metadata)
from app.db import engine
from app.models.garden_member import GardenInvitation
from app.models.plant import CareInfo, Harvest, Plant, PlantType, UnitType
from app.models.site_invitation import SiteInvitation
from app.models.user import UserStatus
from app.schemas.garden import GardenCreate
from app.schemas.user import UserCreate
from app.services.garden import create_garden
from app.services.user import create_user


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
        await session.commit()

    await engine.dispose()
    print(f"Seeded {os.environ['TEST_EMAIL']} with garden {garden.slug!r}")


if __name__ == "__main__":
    asyncio.run(seed())
