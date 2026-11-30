// Tipos mínimos do runtime Deno para checagem com `tsc -p tsconfig.functions.json`.
// No deploy, o Supabase usa os tipos reais do Deno.
declare namespace Deno {
  export const env: { get(key: string): string | undefined }
  export function serve(handler: (req: Request) => Response | Promise<Response>): unknown
}
