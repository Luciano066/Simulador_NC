import { useState } from "react";

const CONTENT_ID = "simulator-explanation-content";

export function SimulatorExplanation() {
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      className={`simulator-explanation ${expanded ? "is-expanded" : ""}`}
      aria-labelledby="simulator-explanation-title"
    >
      <h3 id="simulator-explanation-title" className="visually-hidden">Entenda o simulador</h3>
      <button
        type="button"
        className="explanation-toggle"
        aria-expanded={expanded}
        aria-controls={CONTENT_ID}
        onClick={() => setExpanded((current) => !current)}
      >
        <span>
          <span className="eyebrow">Guia de leitura</span>
          <span className="explanation-title">Entenda o simulador</span>
        </span>
        <span className="explanation-action">
          {expanded ? "Recolher" : "Expandir"}
          <span className="chevron" aria-hidden="true">{expanded ? "▴" : "▾"}</span>
        </span>
      </button>

      <div id={CONTENT_ID} className="explanation-content" hidden={!expanded}>
        <p className="explanation-intro">
          Este simulador calcula trajetórias orbitais e potenciais efetivos para corpos massivos ou fótons
          próximos a um objeto compacto. No modo clássico, ele usa o espaço-tempo de Schwarzschild. No modo
          não comutativo, o parâmetro θ introduz uma escala de não comutatividade que espalha a distribuição de
          massa e pode modificar o potencial e as trajetórias.
        </p>

        <div className="explanation-grid">
          <section>
            <h4>Como interpretar os gráficos</h4>
            <p>
              O <strong>potencial efetivo</strong> reúne os efeitos gravitacionais e do momento angular. A energia
              da partícula é comparada a esse potencial para identificar regiões permitidas, pontos de retorno e
              possíveis tipos de órbita. A <strong>trajetória orbital</strong> mostra a projeção do movimento no
              plano x–y, incluindo aproximação, deflexão, órbitas ligadas e eventual captura.
            </p>
          </section>

          <section>
            <h4>Parâmetros dos dois modos</h4>
            <dl className="parameter-definitions">
              <div><dt>Massa central (M)</dt><dd>No modo clássico, define a escala do campo e dos raios característicos.</dd></div>
              <div><dt>Energia (E)</dt><dd>Influencia as regiões acessíveis e a possibilidade de permanecer ligado ou escapar.</dd></div>
              <div><dt>Momento angular (L)</dt><dd>Controla a barreira centrífuga e a curvatura da trajetória.</dd></div>
              <div><dt>Raio inicial (r₀)</dt><dd>No modo clássico, determina onde a integração começa e deve estar em uma região permitida.</dd></div>
              <div><dt>θ e rst</dt><dd>No modo não comutativo legado, θ controla a correção não comutativa e rst define a referência radial inicial.</dd></div>
              <div><dt>Número de pontos (n)</dt><dd>Ajusta a resolução numérica; valores maiores podem elevar o tempo de cálculo.</dd></div>
            </dl>
          </section>

          <section>
            <h4>Referências físicas</h4>
            <p>
              Em unidades geometrizadas, com G = c = 1, o caso clássico tem <strong>horizonte de eventos</strong>
              em r = 2M, a fronteira sem retorno para observadores externos, e <strong>esfera de fótons</strong> em
              r = 3M, associada a órbitas circulares instáveis da luz. Essas posições fixas são referências de
              Schwarzschild clássico; as correções não comutativas podem alterar a região central e o comportamento.
            </p>
          </section>

          <section>
            <h4>Antes de simular</h4>
            <p>
              Editar os controles não recalcula os resultados automaticamente. Clique em
              <strong> Gerar simulação</strong> para aplicar as mudanças aos dois gráficos. Conforme os parâmetros,
              podem surgir trajetórias de captura, espalhamento ou órbitas ligadas. Combinações incompatíveis com a
              energia disponível podem não gerar uma órbita válida.
            </p>
          </section>
        </div>
      </div>
    </section>
  );
}
