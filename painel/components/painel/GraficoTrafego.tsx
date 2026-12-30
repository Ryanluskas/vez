const numeros = new Intl.NumberFormat("pt-BR");

export function GraficoTrafego({ totalRecebidas, totalEnviadas }: {
  totalRecebidas: number | null;
  totalEnviadas: number | null;
}) {
  const completas = totalRecebidas !== null && totalEnviadas !== null;
  const maximo = Math.max(1, totalRecebidas ?? 0, totalEnviadas ?? 0);
  const series = [
    { nome: "Recebidas", valor: totalRecebidas, tom: "recebidas" },
    { nome: "Enviadas", valor: totalEnviadas, tom: "enviadas" },
  ];

  return (
    <figure className="vez-traffic-chart" aria-labelledby="vez-trafego-legenda">
      <figcaption id="vez-trafego-legenda" className="sr-only">
        Total de mensagens registradas por direção
      </figcaption>
      <dl>
        {series.map(({ nome, valor, tom }) => (
          <div key={tom} className="vez-traffic-row">
            <dt><span className="vez-series-dot" data-serie={tom} aria-hidden="true" />{nome}</dt>
            <dd>
              <span className="vez-traffic-track" aria-hidden="true">
                {completas && valor !== null && <span data-serie={tom} style={{ width: `${valor / maximo * 100}%` }} />}
              </span>
              <strong className="num">{valor === null ? <span aria-label="Indisponível">—</span> : numeros.format(valor)}</strong>
            </dd>
          </div>
        ))}
      </dl>
      {!completas && <p className="vez-traffic-empty">A comparação depende da leitura dos dois totais.</p>}
      {totalRecebidas === 0 && totalEnviadas === 0 && <p className="vez-traffic-empty">Os totais aparecem aqui quando houver mensagens registradas.</p>}
    </figure>
  );
}
