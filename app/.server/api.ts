import { ApiClientError, createApiClient } from "~/lib/api-client";
import { destroyUserSession } from "~/.server/session";
import type {
  AdminInvitation,
  AdminInvitationPayload,
  CareInfo,
  FeedbackPayload,
  ForgotPasswordPayload,
  Garden,
  GardenCreatePayload,
  GardenInvitation,
  GardenMember,
  GardenUpdatePayload,
  Harvest,
  HarvestCreatePayload,
  HarvestUpdatePayload,
  LoginPayload,
  Note,
  NoteCreatePayload,
  NoteUpdatePayload,
  Plant,
  PlantCreatePayload,
  PlantUpdatePayload,
  RegisterPayload,
  RegisterResponse,
  ResetPasswordPayload,
  SetRolePayload,
  TokenResponse,
  User,
  UserRole,
  UserUpdatePayload,
} from "~/lib/types";

// `returnTo` is where to bring the user back to if the session has expired and
// they have to sign in again.
function client(token?: string, returnTo?: string) {
  const api = createApiClient(process.env.API_BASE_URL!, token);

  async function guard<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        throw await destroyUserSession(returnTo);
      }
      throw err;
    }
  }

  return {
    get: <T>(path: string) => guard<T>(() => api.get<T>(path)),
    post: <T>(path: string, body?: unknown) => guard<T>(() => api.post<T>(path, body)),
    patch: <T>(path: string, body: unknown) => guard<T>(() => api.patch<T>(path, body)),
    delete: (path: string) => guard<void>(() => api.delete(path)),
  };
}

// Auth
// These calls carry no session token, so a 401 means bad credentials, not an
// expired session: skip guard()'s redirect to login and let the route
// show the API's error.
// The API limits them per IP, so pass on the visitor's: without it, all our users
// would share one limit. server.js has already replaced whatever the browser sent in
// this header with the verified address.
function authClient(request: Request) {
  const ip = request.headers.get("X-Forwarded-For");
  return createApiClient(
    process.env.API_BASE_URL!,
    undefined,
    ip ? { "X-Forwarded-For": ip } : undefined
  );
}

export async function registerUser(
  request: Request,
  data: RegisterPayload
): Promise<RegisterResponse> {
  return authClient(request).post<RegisterResponse>("/auth/register", data);
}

export async function loginUser(
  request: Request,
  data: LoginPayload
): Promise<TokenResponse> {
  return authClient(request).post<TokenResponse>("/auth/login", data);
}

export async function forgotPassword(
  request: Request,
  data: ForgotPasswordPayload
): Promise<void> {
  return authClient(request).post<void>("/auth/forgot-password", data);
}

export async function resetPassword(
  request: Request,
  data: ResetPasswordPayload
): Promise<void> {
  return authClient(request).post<void>("/auth/reset-password", data);
}

// Users
export async function getMe(token: string, returnTo?: string): Promise<User> {
  return client(token, returnTo).get<User>("/users/me");
}

export async function updateMe(
  token: string,
  data: UserUpdatePayload
): Promise<User> {
  return client(token).patch<User>("/users/me", data);
}

// Gardens
export async function listGardens(token: string): Promise<Garden[]> {
  return client(token).get<Garden[]>("/gardens");
}

export async function getGarden(token: string, slug: string): Promise<Garden> {
  return client(token).get<Garden>(`/gardens/${slug}`);
}

export async function createGarden(
  token: string,
  data: GardenCreatePayload
): Promise<Garden> {
  return client(token).post<Garden>("/gardens", data);
}

export async function updateGarden(
  token: string,
  slug: string,
  data: GardenUpdatePayload
): Promise<Garden> {
  return client(token).patch<Garden>(`/gardens/${slug}`, data);
}

export async function deleteGarden(
  token: string,
  slug: string
): Promise<void> {
  return client(token).delete(`/gardens/${slug}`);
}

// Garden notes
export async function listGardenNotes(
  token: string,
  gardenSlug: string
): Promise<Note[]> {
  return client(token).get<Note[]>(`/gardens/${gardenSlug}/notes`);
}

export async function createGardenNote(
  token: string,
  gardenSlug: string,
  data: NoteCreatePayload
): Promise<Note> {
  return client(token).post<Note>(`/gardens/${gardenSlug}/notes`, data);
}

export async function updateGardenNote(
  token: string,
  gardenSlug: string,
  noteId: string,
  data: NoteUpdatePayload
): Promise<Note> {
  return client(token).patch<Note>(
    `/gardens/${gardenSlug}/notes/${noteId}`,
    data
  );
}

export async function deleteGardenNote(
  token: string,
  gardenSlug: string,
  noteId: string
): Promise<void> {
  return client(token).delete(`/gardens/${gardenSlug}/notes/${noteId}`);
}

// Plants
export async function listPlants(
  token: string,
  gardenSlug: string
): Promise<Plant[]> {
  return client(token).get<Plant[]>(`/gardens/${gardenSlug}/plants`);
}

export async function getPlant(
  token: string,
  gardenSlug: string,
  plantId: string
): Promise<Plant> {
  return client(token).get<Plant>(`/gardens/${gardenSlug}/plants/${plantId}`);
}

export async function createPlant(
  token: string,
  gardenSlug: string,
  data: PlantCreatePayload
): Promise<Plant> {
  return client(token).post<Plant>(`/gardens/${gardenSlug}/plants`, data);
}

export async function updatePlant(
  token: string,
  gardenSlug: string,
  plantId: string,
  data: PlantUpdatePayload
): Promise<Plant> {
  return client(token).patch<Plant>(
    `/gardens/${gardenSlug}/plants/${plantId}`,
    data
  );
}

export async function deletePlant(
  token: string,
  gardenSlug: string,
  plantId: string
): Promise<void> {
  return client(token).delete(`/gardens/${gardenSlug}/plants/${plantId}`);
}

export async function getPlantCareInfo(
  token: string,
  gardenSlug: string,
  plantId: string
): Promise<CareInfo> {
  return client(token).post<CareInfo>(
    `/gardens/${gardenSlug}/plants/${plantId}/care`
  );
}

// Harvests
export async function createHarvest(
  token: string,
  gardenSlug: string,
  plantId: string,
  data: HarvestCreatePayload
): Promise<Harvest> {
  return client(token).post<Harvest>(
    `/gardens/${gardenSlug}/plants/${plantId}/harvests`,
    data
  );
}

export async function updateHarvest(
  token: string,
  gardenSlug: string,
  plantId: string,
  harvestId: string,
  data: HarvestUpdatePayload
): Promise<Harvest> {
  return client(token).patch<Harvest>(
    `/gardens/${gardenSlug}/plants/${plantId}/harvests/${harvestId}`,
    data
  );
}

export async function deleteHarvest(
  token: string,
  gardenSlug: string,
  plantId: string,
  harvestId: string
): Promise<void> {
  return client(token).delete(
    `/gardens/${gardenSlug}/plants/${plantId}/harvests/${harvestId}`
  );
}

// Notes
export async function createNote(
  token: string,
  gardenSlug: string,
  plantId: string,
  data: NoteCreatePayload
): Promise<Note> {
  return client(token).post<Note>(
    `/gardens/${gardenSlug}/plants/${plantId}/notes`,
    data
  );
}

export async function updateNote(
  token: string,
  gardenSlug: string,
  plantId: string,
  noteId: string,
  data: NoteUpdatePayload
): Promise<Note> {
  return client(token).patch<Note>(
    `/gardens/${gardenSlug}/plants/${plantId}/notes/${noteId}`,
    data
  );
}

export async function deleteNote(
  token: string,
  gardenSlug: string,
  plantId: string,
  noteId: string
): Promise<void> {
  return client(token).delete(
    `/gardens/${gardenSlug}/plants/${plantId}/notes/${noteId}`
  );
}

// Garden members
export async function listMembers(
  token: string,
  gardenSlug: string
): Promise<GardenMember[]> {
  return client(token).get<GardenMember[]>(`/gardens/${gardenSlug}/members`);
}

export async function inviteMember(
  token: string,
  gardenSlug: string,
  email: string
): Promise<GardenInvitation> {
  return client(token).post<GardenInvitation>(
    `/gardens/${gardenSlug}/members/invite`,
    { email }
  );
}

export async function removeMember(
  token: string,
  gardenSlug: string,
  userId: string
): Promise<void> {
  return client(token).delete(`/gardens/${gardenSlug}/members/${userId}`);
}

// Admin
export async function listAdminUsers(token: string): Promise<User[]> {
  return client(token).get<User[]>("/admin/users");
}

export async function listAdminGardens(token: string): Promise<Garden[]> {
  return client(token).get<Garden[]>("/admin/gardens");
}

export async function approveUsers(token: string, userId: string): Promise<User> {
  return client(token).patch<User>(`/admin/users/${userId}/approve`, {});
}

export async function suspendUsers(token: string, userId: string): Promise<User> {
  return client(token).patch<User>(`/admin/users/${userId}/suspend`, {});
}

export async function setUserRole(
  token: string,
  userId: string,
  role: UserRole
): Promise<User> {
  const payload: SetRolePayload = { role };
  return client(token).patch<User>(`/admin/users/${userId}/role`, payload);
}

// Garden invitations
export async function acceptInvitation(
  token: string,
  invitationToken: string,
  returnTo?: string
): Promise<GardenMember> {
  return client(token, returnTo).post<GardenMember>(
    `/invitations/${encodeURIComponent(invitationToken)}/accept`
  );
}

// Admin invitations
export async function sendAdminInvitation(
  token: string,
  payload: AdminInvitationPayload
): Promise<AdminInvitation> {
  return client(token).post<AdminInvitation>("/admin/invitations", payload);
}

export async function listAdminInvitations(
  token: string
): Promise<AdminInvitation[]> {
  return client(token).get<AdminInvitation[]>("/admin/invitations");
}

// Feedback
export async function submitFeedback(
  token: string,
  data: FeedbackPayload
): Promise<{ issue_url: string }> {
  return client(token).post<{ issue_url: string }>("/feedback", data);
}
