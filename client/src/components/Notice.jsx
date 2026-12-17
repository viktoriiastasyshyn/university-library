export default function Notice({loading,error}) {
  if (loading) return <p role="status" className="notice">Завантаження…</p>;
  if (error) return <p role="alert" className="notice error">{error}</p>;
  return null;
}
