import type { PathInfo } from "../core/paths";

interface Props {
  paths: PathInfo[];
  value: string;
  onChange: (path: string) => void;
  placeholder?: string;
}

export function PathSelect({ paths, value, onChange, placeholder = "Choose key…" }: Props) {
  return (
    <select className="path-select" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {value && !paths.some((p) => p.path === value) && <option value={value}>{value}</option>}
      {paths.map((p) => (
        <option key={p.path} value={p.path}>
          {p.path} ({p.types.join(" | ")})
        </option>
      ))}
    </select>
  );
}
