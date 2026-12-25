/** Lo que el mapa necesita de los estilos de MapLibre, más los puntos propios. */
export const mapCss = `
.maplibregl-map{position:relative;overflow:hidden;-webkit-tap-highlight-color:transparent}
.maplibregl-canvas-container,.maplibregl-canvas{position:absolute;left:0;top:0}
.maplibregl-canvas-container.maplibregl-interactive{cursor:grab;user-select:none;-webkit-user-select:none}.maplibregl-canvas-container.maplibregl-interactive:active{cursor:grabbing}
.maplibregl-canvas-container.maplibregl-touch-zoom-rotate.maplibregl-touch-drag-pan,.maplibregl-canvas-container.maplibregl-touch-zoom-rotate.maplibregl-touch-drag-pan .maplibregl-canvas{touch-action:none}
.maplibregl-control-container{display:none}
.maplibregl-marker{position:absolute;top:0;left:0;will-change:transform}
.maplibregl-canvas:focus-visible{outline:2px solid var(--glow,#8CCBAA);outline-offset:-3px}
.map-pick{width:26px;height:26px;border-radius:50%;background:var(--glow,#8CCBAA);border:4px solid var(--card,#121614);box-shadow:0 0 0 9px color-mix(in srgb,var(--glow,#8CCBAA) 26%,transparent),0 4px 14px rgb(0 0 0/.4);box-sizing:border-box;cursor:grab}
.map-here{width:18px;height:18px;border-radius:50%;background:#5B9BF0;border:3px solid #fff;box-shadow:0 0 0 8px rgb(91 155 240/.22);box-sizing:border-box}
`;
