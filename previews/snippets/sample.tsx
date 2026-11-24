export function Swatch({ hex, label }: { hex: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button className="swatch" style={{ background: hex }} onClick={() => setOpen(!open)}>
      {label ?? hex} {open && <span aria-hidden>✓</span>}
    </button>
  );
}
