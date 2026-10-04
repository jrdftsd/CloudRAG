// Startup chooses one of two checked-in profiles. HTTP input cannot select
// a provider, profile, arbitrary file path, endpoint or credential.
export function serverGenerationConfigPath(args = []) {
  if (args.length === 0) return 'config/generation.openai.json';
  if (args.length === 1 && args[0] === '--local') return 'config/generation.local.json';
  throw new Error('Use no arguments for OpenAI answers, or --local for Ollama.');
}
