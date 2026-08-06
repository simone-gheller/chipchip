import { useRef } from "react";
import type { ChangeEvent, KeyboardEvent } from "react";
import "./CodeInput.css";

interface CodeInputProps {
  length?: number;
  value: string;
  onChange: (value: string) => void;
}

export default function CodeInput({ length = 6, value, onChange }: CodeInputProps) {
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const chars = value.padEnd(length, " ").slice(0, length).split("");

  function setChar(index: number, char: string) {
    const next = chars.slice();
    next[index] = char;
    onChange(next.join("").trimEnd());
  }

  function handleChange(index: number, e: ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const char = raw.slice(-1) ?? "";
    setChar(index, char || " ");
    if (char && index < length - 1) {
      inputsRef.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !chars[index]?.trim() && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  }

  return (
    <div className="code-input">
      {chars.map((char, index) => (
        <input
          key={index}
          ref={(el) => {
            inputsRef.current[index] = el;
          }}
          className="code-input__cell"
          inputMode="text"
          maxLength={1}
          value={char.trim()}
          onChange={(e) => handleChange(index, e)}
          onKeyDown={(e) => handleKeyDown(index, e)}
        />
      ))}
    </div>
  );
}
