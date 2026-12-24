/** Repite una acción mientras se mantiene presionado un botón. */
export function createRepeater(everyMs = 180) {
  let timer: ReturnType<typeof setInterval> | undefined;
  function stop() {
    clearInterval(timer);
    timer = undefined;
  }
  return {
    start(action: () => void) {
      stop();
      action();
      timer = setInterval(action, everyMs);
    },
    stop,
  };
}
