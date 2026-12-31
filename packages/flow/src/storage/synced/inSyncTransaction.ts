/** Run only IndexedDB work inside this transaction and resolve after commit. */
export function inSyncTransaction<T>(
  db: IDBDatabase,
  stores: readonly string[],
  work: (tx: IDBTransaction) => Promise<T>,
  options?: IDBTransactionOptions
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx =
      options === undefined
        ? db.transaction(stores, "readwrite")
        : db.transaction(stores, "readwrite", options);
    let answer: { value: T } | null = null;
    tx.oncomplete = () => {
      if (answer === null) {
        reject(new Error("The transaction committed before its work finished"));
        return;
      }
      resolve(answer.value);
    };
    tx.onabort = () => reject(tx.error ?? new Error("The transaction aborted"));
    (async () => await work(tx))().then(
      (value) => {
        answer = { value };
      },
      (error: unknown) => {
        reject(error);
        try {
          tx.abort();
        } catch {
          // Already finished: the rejection above stands.
        }
      }
    );
  });
}
