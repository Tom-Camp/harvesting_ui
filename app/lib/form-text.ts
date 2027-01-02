/**
 * A textarea's submitted value, or "" if it is missing. Forms can submit a line break
 * as CRLF, but `maxLength` counts it as one character: convert it to LF, so that text
 * at the limit isn't too long for the API.
 */
export function getFormText(form: FormData, name: string): string {
  return String(form.get(name) ?? "").replace(/\r\n/g, "\n");
}
