// something@something.something, with no spaces
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Returns an error message, or null when the registration is valid
export function validateRegistration({ name, email }) {
  if (typeof name !== 'string' || name.trim() === '') return 'name is required';
  if (name.trim().length > 100) return 'name must be 100 characters or fewer';
  if (typeof email !== 'string' || email.length > 254 || !EMAIL.test(email.trim())) {
    return 'email must be a valid email address';
  }
  return null;
}
