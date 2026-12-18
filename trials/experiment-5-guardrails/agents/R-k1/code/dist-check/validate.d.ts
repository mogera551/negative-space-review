import type { UploadQueueEventName } from './types.ts';
export declare const DEFAULT_CONCURRENCY = 2;
export declare const DEFAULT_RETRIES = 3;
export interface ResolvedOptions {
    /** endpoint の href から末尾の `/` を 1 つ除いたもの(SPEC-35)。 */
    readonly endpointBase: string;
    readonly concurrency: number;
    readonly retries: number;
}
export interface ResolvedFile {
    readonly name: string;
    readonly data: Uint8Array;
    readonly url: URL;
}
/** createUploadQueue の options を検査する(SPEC-36)。外れていれば TypeError / RangeError。 */
export declare function resolveOptions(options: unknown): ResolvedOptions;
/** add の引数を検査し、送り先の URL を組み立てる(SPEC-35, SPEC-36)。 */
export declare function resolveFile(file: unknown, endpointBase: string): ResolvedFile;
/** cancel の id を検査する(SPEC-36)。 */
export declare function checkId(id: unknown): asserts id is string;
/** on の引数を検査する(SPEC-49)。 */
export declare function checkListener(event: unknown, listener: unknown): asserts event is UploadQueueEventName;
