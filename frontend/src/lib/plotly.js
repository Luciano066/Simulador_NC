// Ponto único de acesso ao Plotly.
//
// O bundle "basic" contém apenas scatter, bar e pie, que cobrem todos os
// gráficos do simulador, e tem cerca de 1/4 do tamanho do plotly.js completo.
// Para usar outro tipo de trace (heatmap, contour...), troque por um bundle
// parcial que o inclua, como plotly.js-cartesian-dist-min.
import Plotly from "plotly.js-basic-dist-min";
import createPlotlyComponent from "react-plotly.js/factory";

export { Plotly };

export const Plot = createPlotlyComponent(Plotly);
