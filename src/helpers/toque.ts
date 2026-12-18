// En pantalla táctil deslizar siempre hace scroll: un elemento, un renglón o
// un bloque solo se arrastra si YA estaba elegido (tocar = elegir, arrastrar lo
// elegido = moverlo). Con mouse se arrastra desde el primer intento.
// El CSS acompaña: `touch-action: none` solo en lo elegido.
export const esDedo = (e: { pointerType?: string }) => e.pointerType === "touch" || e.pointerType === "pen";
