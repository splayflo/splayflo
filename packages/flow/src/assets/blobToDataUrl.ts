export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new Error("Unable to read asset as a data URL"));
    });
    reader.addEventListener("error", () => {
      reject(reader.error ?? new Error("Unable to read asset as a data URL"));
    });
    reader.readAsDataURL(blob);
  });
}
