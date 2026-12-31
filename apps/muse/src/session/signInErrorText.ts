import {
  BANNED_USER_ERROR,
  BANNED_USER_TEXT,
  NOT_INVITED_ERROR,
  NOT_INVITED_TEXT,
  SIGN_IN_FAILED_TEXT,
} from "./constants";

/** The line the signed-out screen shows for Better Auth's `?error=` code. */
export function signInErrorText(code: string): string {
  if (code === NOT_INVITED_ERROR) {
    return NOT_INVITED_TEXT;
  }
  if (code === BANNED_USER_ERROR) {
    return BANNED_USER_TEXT;
  }
  return SIGN_IN_FAILED_TEXT;
}
