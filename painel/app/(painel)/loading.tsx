export default function CarregandoPainel() {
  return (
    <div className="vez-page vez-loading" role="status">
      <span className="sr-only">Carregando painel…</span>
      <div aria-hidden="true">
        <div className="vez-skeleton" style={{ width: "12rem", height: "2rem" }} />
        <div className="vez-skeleton" style={{ width: "min(24rem, 85%)", height: "0.9rem", marginTop: "0.75rem" }} />
        <div className="vez-loading-strip">
          {Array.from({ length: 4 }, (_, indice) => <div className="vez-skeleton" key={indice} />)}
        </div>
        <div className="vez-skeleton vez-loading-plot" />
      </div>
    </div>
  );
}
