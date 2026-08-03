import { useEffect, useRef } from "react";

function preventNumberInputWheel(event) {
  event.preventDefault();
  event.currentTarget.blur();
}

export function NumericInput(props) {
  const inputRef = useRef(null);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return undefined;

    input.addEventListener("wheel", preventNumberInputWheel, { passive: false });
    return () => input.removeEventListener("wheel", preventNumberInputWheel);
  }, []);

  return <input {...props} ref={inputRef} type="number" />;
}
