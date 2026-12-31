import type { ExportDirectory, ExportSink } from "./types";

/** Writes each file into the picked folder, replacing one of the same name. */
export function directorySink(directory: ExportDirectory): ExportSink {
  return {
    write: async (name, blob) => {
      const handle = await directory.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
    },
  };
}
