/** Monochrome galaxy atmosphere: slow graphite nebulae behind all glass surfaces. */
export default function AmbientField() {
  return (
    <div className="ambient-field" aria-hidden="true">
      <div className="ambient-cloud ambient-cloud--a" />
      <div className="ambient-cloud ambient-cloud--b" />
      <div className="ambient-cloud ambient-cloud--c" />
      <div className="ambient-cloud ambient-cloud--d" />
    </div>
  );
}
