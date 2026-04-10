/**
 * Executes share action and falls back to copy when sharing fails.
 *
 * @param {{ title: string, message: string, fallbackTitle?: string }} input
 * @param {{ share: (payload: { title: string, message: string }) => Promise<unknown>, copy: (text: string, label?: string) => Promise<void> }} deps
 */
export async function runShareWorkflow(input, deps) {
  const { title, message, fallbackTitle } = input;
  try {
    await deps.share({
      title,
      message,
    });
  } catch {
    await deps.copy(message, fallbackTitle || `${title} copied instead`);
  }
}
