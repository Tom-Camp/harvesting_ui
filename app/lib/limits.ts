// Maximum lengths the API accepts. Keep in step with app/schemas/validators.py there.
// Passwords are left out on purpose: their limit is in bytes, and `maxLength` would
// silently cut off a pasted one.
export const NAME_MAX = 100;
export const LOCATION_MAX = 200;
export const TEXT_MAX = 5_000;
