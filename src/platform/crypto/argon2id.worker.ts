import { argon2id } from "hash-wasm";
import type { Argon2idParameters } from "../../core/backup/encryption-types.ts";

interface Argon2idWorkerRequest {
  readonly password: ArrayBuffer;
  readonly salt: ArrayBuffer;
  readonly parameters: Argon2idParameters;
}

interface Argon2idWorkerScope {
  onmessage: ((event: MessageEvent<Argon2idWorkerRequest>) => void) | null;
  postMessage(message: { readonly key?: ArrayBuffer; readonly error?: string }, transfer?: Transferable[]): void;
}

const scope = self as unknown as Argon2idWorkerScope;

scope.onmessage = async (event) => {
  const password = new Uint8Array(event.data.password);
  const salt = new Uint8Array(event.data.salt);
  try {
    const derived = await argon2id({
      password,
      salt,
      memorySize: event.data.parameters.memoryKiB,
      iterations: event.data.parameters.iterations,
      parallelism: event.data.parameters.parallelism,
      hashLength: event.data.parameters.outputBytes,
      outputType: "binary",
    });
    if (!(derived instanceof Uint8Array)) throw new Error("Unexpected Argon2id output type.");
    const transferable = derived.slice();
    derived.fill(0);
    scope.postMessage({ key: transferable.buffer }, [transferable.buffer]);
  } catch {
    scope.postMessage({ error: "Argon2id derivation failed." });
  } finally {
    password.fill(0);
    salt.fill(0);
  }
};
