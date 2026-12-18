export function notify(message: string) {
  window.dispatchEvent(new CustomEvent<string>('wavelength:notice', { detail: message }));
}
