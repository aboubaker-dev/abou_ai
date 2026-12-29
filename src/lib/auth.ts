/** Talks to the server's account routes. The session lives in an HttpOnly cookie. */
async function call(path: string, body?: unknown): Promise<{ email: string | null; byEmail?: boolean }> {
  let res: Response;
  try {
    res = await fetch(`/api/auth/${path}`, body === undefined ? undefined : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  } catch {
    throw new Offline();
  }
  const data = await res.json().catch(() => null);
  if (!data) throw new Offline();
  if (!res.ok) throw new Error(data.error?.message ?? 'Something went wrong.');
  return data;
}

export class Offline extends Error {
  constructor() { super('The server is not running.'); }
}

export const whoAmI = () => call('me').then((d) => d.email);
export const signIn = (email: string, password: string) => call('login', { email, password }).then((d) => d.email!);

export interface SignUp { email: string; password: string; age: string; gender: string; phone: string }
/** Sends the code. The answer says whether it went by email or to the server window. */
export const requestCode = (form: SignUp) => call('register', form).then((d) => ({ byEmail: Boolean(d.byEmail) }));
export const verifyCode = (email: string, code: string) => call('verify', { email, code }).then((d) => d.email!);
export const signOut = () => call('logout', {}).catch(() => null).then(() => location.reload());
