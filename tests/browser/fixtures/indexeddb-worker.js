import {
  closeIndexedDBDatabase,
  openIndexedDBDatabase,
  runIndexedDBTransaction,
} from "/dist/core/persistence/providers/indexeddb/database.js";

self.addEventListener("message", async (event) => {
  const message = event.data;
  if (message?.type !== "increment") return;
  let database;
  try {
    database = await openIndexedDBDatabase(message.databaseName);
    for (let index = 0; index < message.count; index += 1) {
      await runIndexedDBTransaction(database, ["revisions"], "readwrite", async (transaction) => {
        const key = [message.namespace, "browser-conformance", message.scopeId];
        const current = await transaction.get("revisions", key);
        await transaction.put("revisions", {
          namespace: message.namespace,
          collection: "browser-conformance",
          scopeId: message.scopeId,
          revision: (current?.revision ?? 0) + 1,
        });
      });
    }
    self.postMessage({
      type: "complete",
      requestId: message.requestId,
      count: message.count,
    });
  } catch (error) {
    self.postMessage({
      type: "error",
      requestId: message.requestId,
      message: error instanceof Error ? error.message : String(error),
    });
  } finally {
    if (database !== undefined) closeIndexedDBDatabase(database);
  }
});
