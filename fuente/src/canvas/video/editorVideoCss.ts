// El aspecto de base de Pizarrita Edit Pro para video (2026-09-28). Va en el bundle y se pone
// una sola vez en la página; los temas lo visten encima con sus propias reglas (clases `ev_*`).
// Los colores salen de variables con respaldo, para que un tema cambie la paleta sin reescribir
// cada regla.
export const CSS_EDITOR_VIDEO = `
.contenedor[data-tipo="video"].video_editando { --pz-programa: "Pizarrita Director Cut"; }
:root:has(#hoja[data-tipo="video"] .video_editando) { --pz-programa-principal: "Pizarrita Director Cut"; }
/* La ventana de la hoja es la del programa (2026-09-28): su título dice Pizarrita Director Cut, y el
   editor no dibuja otra ventana adentro (sin barra propia ni marco). */
:root:has(#hoja[data-tipo="video"] .video_editando) .pz-hoja-nombre::after { content: " - Pizarrita Director Cut" !important; }
.ev_ventana:not(.ev_compacta) { border: 0; }
/* Adentro, como PL Studios (2026-09-28): con ventana propia se esconden la barra de título, la de
   estado y el borde de herramientas de la hoja (el editor es la ventana); lo pegado a la idea no
   flota en la hoja: está en el Browser. */
:root:has(.ev_con_ventana) #hoja::before,
:root:has(.ev_con_ventana) #hoja > .pz-hoja-titulo,
:root:has(.ev_con_ventana) #hoja > .pz-hoja-estado,
:root:has(.ev_con_ventana) .pz-estado { display: none !important; }
:root:has(.ev_con_ventana) #hoja { padding: 0 !important; }
:root:has(.ideas_principal .video_editando) #hoja :is(.ideas_voladoras, .ideas_fijas) { display: none !important; }
.ev_programa { background: transparent; }
.ev_programa > .cr_menu { display: flex; flex-wrap: wrap; }
.ev_titulo_icono { display: inline-block; width: 16px; height: 16px; flex: none; }
/* El menú en la franja de la ventana de la hoja: como un menú del sistema (el color de la ventana,
   sin mayúsculas); la lista, del mismo aire. Adentro, el editor sigue oscuro. */
:root .ev_menu_hoja { font: var(--w-tam, 12px) / 1.2 var(--w-letra, system-ui, sans-serif); color: var(--w-negro, #000); }
.ev_menu_hoja { position: absolute; z-index: 3; display: flex; align-items: center; box-sizing: border-box; padding: 0 4px; }
:root #hoja .ev_menu_hoja .cr_menu { display: flex; flex-wrap: wrap; background: none; box-shadow: none; color: inherit; margin: 0; padding: 0; }
:root #hoja .ev_menu_hoja .cr_menu_nombre { text-transform: none; background: none; color: inherit; font: inherit; padding: 3px 8px; letter-spacing: normal; }
:root #hoja .ev_menu_hoja .cr_menu_nombre:hover, :root #hoja .ev_menu_hoja .cr_menu_abierto > .cr_menu_nombre { background: var(--w-azul, #000080); color: #fff; }
:root .caja_ritmos.cr_portal.ev_portal .cr_menu_lista { background: var(--w-cara, #c0c0c0); color: var(--w-negro, #000); border: 1px solid var(--w-sombra, #808080); box-shadow: var(--w-bisel-ventana, 2px 2px 0 rgba(0,0,0,.35)); font: var(--w-tam, 12px) / 1.3 var(--w-letra, system-ui, sans-serif); border-radius: 0; }
:root .caja_ritmos.cr_portal.ev_portal .cr_menu_item:hover:not(:disabled) { background: var(--w-azul, #000080); color: #fff; }
:root .caja_ritmos.cr_portal.ev_portal .cr_menu_raya { background: var(--w-sombra, #808080); box-shadow: 0 1px var(--w-luz, #fff); }
.ev_cuerpo { display: flex; align-items: stretch; min-width: 0; }
.ev_principal { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.ev_browser { width: 190px; flex: none; display: flex; flex-direction: column; min-height: 0; background: var(--ev-panel); border-right: 1px solid var(--ev-borde); overflow: hidden; }
.ev_browser_pestanas { display: flex; border-bottom: 1px solid var(--ev-borde); }
.ev_browser_pestanas .ev_btn { flex: 1; }
.ev_browser_pestanas .ev_btn.activo { background: var(--ev-sel); }
.ev_browser_lista { flex: 1 1 0; min-height: 0; overflow-y: auto; }
.ev_browser_item { display: flex; gap: 5px; align-items: center; padding: 3px 6px; cursor: grab; white-space: nowrap; }
.ev_browser_item:hover { background: var(--ev-sel); }
.ev_browser_item.elegido { background: rgba(242,193,78,.22); }
.ev_browser_juntos { margin: 4px; border: 1px solid var(--ev-borde); }
.ev_browser_icono { width: 14px; text-align: center; flex: none; }
.ev_browser_nombre { flex: 1; overflow: hidden; text-overflow: ellipsis; }
.ev_browser_nombre small { color: var(--ev-apagado); }
.ev_browser_dura { color: var(--ev-apagado); font-variant-numeric: tabular-nums; }
.ev_browser_buscar { margin: 4px; background: var(--ev-fondo); color: var(--ev-tinta); border: 1px solid var(--ev-borde); font: inherit; padding: 2px 4px; }
@media (max-width: 700px) {
  .ev_cuerpo { flex-direction: column; }
  .ev_browser { width: auto; max-height: 160px; border-right: 0; border-bottom: 1px solid var(--ev-borde); }
}
.ev_ventana {
  --ev-fondo: #1e1f22; --ev-panel: #2a2c30; --ev-borde: #3b3e44; --ev-tinta: #e8e8e8; --ev-apagado: #8a8f98;
  --ev-acento: #f2c14e; --ev-sel: rgba(120, 170, 255, .28); --ev-clip-v: #3f6fb5; --ev-clip-a: #3f9a6a;
  --ev-clip-borde: rgba(255,255,255,.35); --ev-clip-elegido: #f2c14e; --ev-cabezal: #ff4d4d;
  display: flex; flex-direction: column; gap: 0; width: 100%; min-width: 280px;
  background: var(--ev-fondo); color: var(--ev-tinta); font: 12px/1.3 system-ui, sans-serif;
  border: 1px solid var(--ev-borde); user-select: none; outline: none; position: relative;
}
.ev_btn { background: none; border: 0; color: inherit; font: inherit; padding: 2px 6px; cursor: pointer; border-radius: 0; }
.ev_btn:hover:not(:disabled) { background: rgba(255,255,255,.08); }
.ev_btn:disabled { opacity: .35; cursor: default; }
.ev_btn.activo { color: var(--ev-acento); }
.ev_menus { background: var(--ev-panel); border-bottom: 1px solid var(--ev-borde); }
.ev_menus .cr_menu { display: flex; gap: 2px; padding: 0 2px; }
.ev_arriba { display: flex; gap: 0; min-height: 0; }
.ev_visor { position: relative; flex: 1 1 auto; min-width: 0; background: #000; aspect-ratio: 16 / 9; overflow: hidden; margin: 0 auto; }
.ev_escena { position: absolute; inset: 0; z-index: 0; isolation: isolate; }
.ev_pintura { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 3; touch-action: none; outline: 1px dashed rgba(242,193,78,.6); outline-offset: -1px; }
.ev_pintar_barra { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; padding: 4px 6px; background: var(--ev-panel); border-top: 1px solid var(--ev-borde); }
.ev_pintar_barra input[type=color] { width: 32px; height: 22px; padding: 0; border: 1px solid var(--ev-borde); background: none; }
.ev_pintar_barra label { display: flex; align-items: center; gap: 3px; }
.ev_pintar_barra select, .ev_pintar_barra input[type=number] { background: var(--ev-fondo); color: var(--ev-tinta); border: 1px solid var(--ev-borde); font: inherit; }
.ev_fotogramas { flex-basis: 100%; display: flex; align-items: center; gap: 3px; overflow-x: auto; padding: 2px 0; }
.ev_fotograma { display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 2px; background: none; border: 1px solid var(--ev-borde); color: var(--ev-apagado); font: 9px/1 system-ui, sans-serif; cursor: pointer; flex: none; }
.ev_fotograma.vacio canvas { opacity: .45; }
.ev_fotograma.puesto { border-color: var(--ev-acento); color: var(--ev-acento); background: rgba(242,193,78,.12); }
.ev_texto_vivo { position: absolute; left: 5%; width: 90%; z-index: 4; box-sizing: border-box; margin: 0; padding: 0 .3em; resize: none; overflow: hidden; background: rgba(0,0,0,.18); border: 0; outline: 1px dashed rgba(242,193,78,.8); caret-color: #f2c14e; text-shadow: 0 1px 2px rgba(0,0,0,.6); field-sizing: content; }
.ev_subtitulo { position: absolute; left: 0; right: 0; bottom: 5%; z-index: 3; display: flex; justify-content: center; pointer-events: none; padding: 0 6%; }
.ev_subtitulo span { background: rgba(0,0,0,.6); color: #fff; padding: .15em .45em; border-radius: 3px; font-size: clamp(11px, 2.6vmin, 22px); line-height: 1.3; text-align: center; white-space: pre-wrap; }
.ev_ajustes { display: flex; gap: 2px; margin: 2px 0 4px; }
.ev_ajustes .ev_btn { font-size: 14px; }
:root .ev_ventana .ev_ajustes .ev_btn, :root .ev_ventana .ev_ajustes .ev_btn > i { color: #f2f4f7 !important; }
:root .ev_ventana .ev_ajustes .ev_btn.activo, :root .ev_ventana .ev_ajustes .ev_btn.activo > i { color: var(--ev-acento) !important; }
:root .ev_ventana .ev_ajustes .ev_btn:disabled > i { color: #8a8f98 !important; }
.ev_presentes { display: inline-flex; gap: 3px; margin-left: 8px; align-items: center; }
.ev_presente { font: 600 10px/18px system-ui, sans-serif; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px; color: #111; text-align: center; box-sizing: border-box; }
.ev_modelo_capa { width: 100%; height: 100%; display: block; }
.ev_cab_sub { border-top: 1px solid var(--ev-borde); }
.ev_texto_vivo.con_fondo { background: rgba(0,0,0,.55); text-shadow: none; }
.ev_camino { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2; overflow: visible; }
.ev_camino polyline { fill: none; stroke: #f2c14e; stroke-width: 1.5; stroke-dasharray: 4 3; vector-effect: non-scaling-stroke; }
.ev_camino circle { fill: #7fd1ff; stroke: #000; stroke-width: 1; vector-effect: non-scaling-stroke; }
.ev_camino circle.aqui { fill: #f2c14e; }
.ev_capa { position: absolute; overflow: hidden; display: flex; justify-content: center; }
.ev_capa video, .ev_capa img { width: 100%; height: 100%; object-fit: contain; display: block; }
.ev_capa canvas.ev_dibujo_capa { width: 100%; height: 100%; display: block; }
.ev_capa canvas.ev_titulo_lienzo { width: 100%; height: 100%; display: block; }
.ev_velo { position: absolute; inset: 0; pointer-events: none; background-size: cover; }
.ev_vacio { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--ev-apagado); pointer-events: none; }
.ev_lado { width: 210px; flex: none; background: var(--ev-panel); border-left: 1px solid var(--ev-borde); padding: 6px 8px; overflow-y: auto; max-height: 100%; contain: size; box-sizing: border-box; }
.ev_lado h4 { margin: 4px 0 6px; font-size: 12px; color: var(--ev-acento); font-weight: 600; }
.ev_lado label { display: flex; align-items: center; gap: 6px; margin: 3px 0; }
.ev_lado label span { flex: 1; color: var(--ev-apagado); }
.ev_lado input[type=range] { width: 90px; }
.ev_lado select, .ev_lado input[type=number] { background: var(--ev-fondo); color: var(--ev-tinta); border: 1px solid var(--ev-borde); font: inherit; max-width: 90px; }
.ev_efecto { display: flex; align-items: center; gap: 4px; padding: 2px 0; border-top: 1px solid var(--ev-borde); }
.ev_efecto b { flex: 1; font-weight: 500; }
.ev_nota { color: var(--ev-apagado); font-size: 11px; margin: 6px 0; }
.ev_divisor { flex: none; background: var(--ev-borde); touch-action: none; z-index: 5; }
.ev_divisor:hover, .ev_divisor.agarrado { background: var(--ev-acento); }
.ev_divisor_v { width: 4px; cursor: col-resize; align-self: stretch; }
.ev_divisor_h { height: 4px; cursor: row-resize; }
.ev_cabeceras { position: relative; }
.ev_divisor_cab { position: absolute; top: 0; bottom: 0; right: -2px; background: transparent; }
.ev_cab { position: relative; }
.ev_divisor_pista { position: absolute; left: 0; right: 0; bottom: -2px; height: 4px; background: transparent; }
.ev_browser, .ev_lado { border: 0; }
.ev_herramientas { display: flex; align-items: center; gap: 1px; padding: 2px 4px; background: var(--ev-panel); border-bottom: 1px solid var(--ev-borde); flex-wrap: wrap; }
.ev_herramientas .ev_herr { width: 26px; height: 24px; padding: 0; display: inline-flex; align-items: center; justify-content: center; font-size: 14px; color: var(--ev-tinta); border-radius: 2px; }
.ev_herramientas .ev_herr.puesto { background: rgba(0,0,0,.45); box-shadow: inset 1px 1px 2px rgba(0,0,0,.7), inset -1px -1px 0 rgba(255,255,255,.06); color: var(--ev-acento); }
.ev_herramientas .ev_espacio { min-width: 12px; }
.ev_herramientas .ev_anim_elegir { margin-left: 6px; background: var(--ev-fondo); color: var(--ev-tinta); border: 1px solid var(--ev-borde); font: inherit; height: 22px; }
.ev_herramientas .ev_herr_raya { width: 1px; height: 18px; margin: 0 5px; background: var(--ev-borde); }
/* Los íconos, claros sobre el gris oscuro (2026-09-28, JP: «que se vean más»): los temas pintan
   de negro los botones y aquí se perdían. */
:root .ev_ventana .ev_herramientas .ev_herr, :root .ev_ventana .ev_herramientas .ev_herr > i { color: #f2f4f7 !important; }
:root .ev_ventana .ev_herramientas .ev_herr { font-size: 16px; }
:root .ev_ventana .ev_herramientas .ev_herr:hover:not(:disabled) { background: rgba(255,255,255,.14); }
:root .ev_ventana .ev_herramientas .ev_herr.puesto, :root .ev_ventana .ev_herramientas .ev_herr.puesto > i { color: var(--ev-acento) !important; }
:root .ev_ventana .ev_herramientas .ev_herr:disabled > i { color: #8a8f98 !important; }
.ev_transporte { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; padding: 4px 6px; background: var(--ev-panel); border-top: 1px solid var(--ev-borde); border-bottom: 1px solid var(--ev-borde); }
.ev_reloj { font: 600 16px/1 ui-monospace, monospace; color: var(--ev-acento); min-width: 88px; }
.ev_cuadros { display: flex; gap: 8px; color: var(--ev-apagado); font: 11px ui-monospace, monospace; }
.ev_cuadros b { color: var(--ev-tinta); font-weight: 500; }
.ev_espacio { flex: 1; }
.ev_linea { display: grid; grid-template-columns: 112px 1fr; min-height: 0; }
.ev_cabeceras { background: var(--ev-panel); border-right: 1px solid var(--ev-borde); }
.ev_cab { display: flex; align-items: center; gap: 2px; padding: 0 4px; border-bottom: 1px solid var(--ev-borde); box-sizing: border-box; }
.ev_cab_nombre { flex: 1; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--ev-apagado); }
.ev_cab .ev_btn { padding: 0 3px; font-size: 11px; }
.ev_casetera_onda { flex: none; display: flex; align-items: center; gap: 8px; padding: 3px 6px; border-top: 1px solid var(--ev-borde); flex-wrap: wrap; }
/* Con la letra de su barra (gris clara en todos los temas), no la del editor: de noche no se leía. */
.ev_casetera_onda.ps_cara_cooledit .ev_cuadros, .ev_casetera_onda.ps_cara_cooledit .ev_cuadros b { color: inherit; }
.ev_casetera_onda.ev_casetera_arriba { border-top: 0; border-bottom: 1px solid var(--ev-borde); }
.ev_mixer_abajo { flex: none; position: relative; display: flex; flex-direction: column; overflow: auto; padding-top: 5px; border-top: 1px solid var(--ev-borde); background: var(--ev-panel); }
.ev_mixer_abajo > .ev_divisor_mixer { position: absolute; top: 0; left: 0; right: 0; }
.ev_mixer_abajo > .mx { flex: 1 1 auto; min-height: 0; }
.ev_ventana.ev_llena > .ev_mixer_abajo { flex: none; }
.ev_cab_audio { align-items: stretch; padding: 2px 2px 2px 4px; gap: 3px; }
.ev_cab_col { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; overflow: hidden; }
.ev_cab_f1 { display: flex; align-items: center; gap: 2px; min-width: 0; }
.ev_cab_f1 > .ev_cab_nombre { flex: 1 1 auto; min-width: 0; }
.ev_cab_color { flex: none; width: 12px; height: 12px; padding: 0; border: 1px solid var(--ev-borde); background: none; cursor: pointer; }
.ev_cab_color::-webkit-color-swatch-wrapper { padding: 0; }
.ev_cab_color::-webkit-color-swatch { border: 0; }
.ev_cab_nombre_campo { flex: 1 1 auto; min-width: 0; height: 15px; padding: 0 2px; font: inherit; font-size: 11px; }
.ev_cab .ev_btn_mini { padding: 0 2px; font-size: 9px; line-height: 12px; }
.ev_cab_rism { display: flex; gap: 2px; }
.ev_cab_rism > .ev_btn { flex: 0 0 18px; height: 16px; padding: 0; font: bold 10px/14px sans-serif; text-align: center; border-radius: 2px; }
.ev_cab .ev_btn_armar.activo { background: #d22; color: #fff; border-color: #800; }
.ev_cab .ev_btn_entrada.activo { background: #2a8f3a; color: #fff; border-color: #145; }
.ev_cab .ev_btn_solo.activo { background: #e8c21c; color: #000; border-color: #875; }
.ev_cab .ev_btn_mudo.activo { background: #f28c1c; color: #000; border-color: #853; }
.ev_cab_armada .ev_cab_nombre { color: #f55; }
.ev_cab_mezcla { display: flex; align-items: center; gap: 3px; }
.ev_cab_pan { flex: none; }
.ev_bus { flex: 0 0 42px; min-width: 0; height: 16px !important; min-height: 0 !important; padding: 0 !important; font-size: 10px !important; line-height: 14px !important; }
.ev_entrada { flex: none; width: 100%; min-width: 0; height: 16px !important; min-height: 0 !important; padding: 0 !important; font-size: 10px !important; line-height: 14px !important; }
.ev_cab_fader { flex: 0 0 12px; width: 12px; height: auto; min-height: 0; margin: 0; padding: 0; writing-mode: vertical-lr; direction: rtl; cursor: ns-resize; -webkit-appearance: none; appearance: none; background: transparent; }
/* EL FADER CON LOS COLORES DEL TEMA (JP, 2026-09-30): la canaleta hundida y la tapa como un botón. */
.ev_cab_fader::-webkit-slider-runnable-track { width: 4px; height: 100%; margin: 0 auto; background: var(--ev-fader-canal, var(--ev-fondo)); border: 1px solid var(--ev-borde); box-sizing: border-box; }
.ev_cab_fader::-moz-range-track { width: 4px; background: var(--ev-fader-canal, var(--ev-fondo)); border: 1px solid var(--ev-borde); }
.ev_cab_fader::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 12px; height: 7px; margin-left: -5px; background: linear-gradient(var(--ev-fader-tapa, var(--ev-panel)) 0 2px, var(--ev-acento) 2px 4px, var(--ev-fader-tapa, var(--ev-panel)) 4px); border: 1px solid var(--ev-borde); border-radius: var(--ev-fader-radio, 1px); box-sizing: border-box; }
.ev_cab_fader::-moz-range-thumb { width: 10px; height: 5px; background: linear-gradient(var(--ev-fader-tapa, var(--ev-panel)) 0 2px, var(--ev-acento) 2px 3px, var(--ev-fader-tapa, var(--ev-panel)) 3px); border: 1px solid var(--ev-borde); border-radius: var(--ev-fader-radio, 1px); }
.ev_cab_fader:disabled { opacity: .5; cursor: default; }
.ev_sistema .ev_cab_fader { --ev-fader-canal: var(--w-negro, #000); --ev-fader-tapa: var(--w-cara); }
.ev_sistema .ev_cab_fader::-webkit-slider-thumb { border-color: var(--w-luz, #fff) var(--w-negro, #000) var(--w-negro, #000) var(--w-luz, #fff); }
.ev_medidor_v { flex: 0 0 11px; display: flex; flex-direction: column; gap: 1px; padding: 1px; background: #000; box-sizing: border-box; }
.ev_medidor_pico { flex: 0 0 4px; background: #300; cursor: pointer; }
.ev_medidor_pico.ev_rojo { background: #f22; box-shadow: 0 0 3px #f22; }
.ev_medidor_barras { flex: 1 1 auto; display: flex; gap: 1px; min-height: 0; }
.ev_medidor_lado { flex: 1; background: linear-gradient(to top, #2c2 0 70%, #ec2 70% 88%, #e22 88%); clip-path: inset(calc((1 - var(--nivel, 0)) * 100%) 0 0 0); }
.ev_medidor_lado.ev_satura { background: #f22; }
.ev_cab_regla { border-bottom: 1px solid var(--ev-borde); box-sizing: border-box; }
.ev_marco { overflow-x: auto; overflow-y: hidden; position: relative; }
/* Llenando la ventana agrandada: arriba y las barras quedan como están; la línea toma el resto y
   se desplaza hacia abajo si las pistas no caben. */
.ev_ventana.ev_llena { overflow: hidden; }
.ev_ventana.ev_llena > .ev_cuerpo { flex: 1 1 auto; min-height: 0; }
.ev_ventana.ev_llena .ev_principal { min-height: 0; }
.ev_ventana.ev_llena .ev_principal > * { flex: none; }
.ev_ventana.ev_llena .ev_principal > .ev_linea { flex: 1 1 auto; min-height: 0; overflow-y: auto; align-content: start; }
.ev_ventana.ev_llena .ev_browser { min-height: 0; }
.ev_relleno { position: relative; }
.ev_pegado { position: sticky; left: 0; top: 0; }
.ev_lienzo { display: block; touch-action: none; }
.ev_aviso { padding: 4px 8px; color: var(--ev-acento); background: var(--ev-panel); border-top: 1px solid var(--ev-borde); }
.ev_dialogo { position: absolute; left: 50%; top: 40%; transform: translate(-50%, -50%); z-index: 50; background: var(--ev-panel); border: 1px solid var(--ev-borde); box-shadow: 0 6px 24px rgba(0,0,0,.5); min-width: 240px; }
.ev_dialogo_grande { min-width: 360px; max-width: calc(100% - 16px); max-height: calc(100% - 16px); overflow: auto; top: 50%; }
.ev_lienzo_dialogo { display: block; max-width: 100%; height: auto !important; border: 1px solid var(--ev-borde); }
.ev_dialogo_titulo { padding: 4px 8px; background: var(--ev-fondo); font-weight: 600; }
.ev_dialogo_cuerpo { padding: 8px; display: flex; flex-direction: column; gap: 6px; }
.ev_dialogo_cuerpo label { display: flex; gap: 6px; align-items: center; }
.ev_dialogo_cuerpo label span { flex: 1; }
.ev_dialogo_cuerpo input, .ev_dialogo_cuerpo select { background: var(--ev-fondo); color: var(--ev-tinta); border: 1px solid var(--ev-borde); font: inherit; width: 90px; }
.ev_dialogo_botones { display: flex; justify-content: flex-end; gap: 6px; padding: 6px 8px; border-top: 1px solid var(--ev-borde); }
.ev_compacta .ev_lado { display: none; }
.ev_compacta .ev_cuadros { display: none; }
.ev_menus_portal .cr_menu_lista { font: 12px/1.3 system-ui, sans-serif; }
/* En el teléfono: el visor arriba a todo el ancho, las propiedades debajo, cabeceras angostas. */
@media (max-width: 640px) {
  .ev_arriba { flex-direction: column; }
  .ev_lado { width: auto; border-left: 0; border-top: 1px solid var(--ev-borde); max-height: none; height: 200px; }
  .ev_linea { grid-template-columns: 64px 1fr; }
  .ev_cab_nombre { font-size: 10px; }
  .ev_cuadros { display: none; }
  .ev_menus .cr_menu { flex-wrap: wrap; }
}
/* LA VENTANA DEL SISTEMA (2026-09-30): en los temas de ventanas, los colores, la letra y los biseles
   del sistema (sus variables --w-*); la línea, clara, como los editores de la época. */
/* LOS TEMAS WEB (2026-09-30, JP: «cámbialos»): los colores del tema (fondo, hoja, mensajes, letra,
   línea y resaltado) en vez del gris oscuro. */
.ev_ventana.ev_web {
  scrollbar-color: color-mix(in srgb, var(--letra, #fff) 35%, transparent) transparent;
  --ev-fondo: color-mix(in srgb, var(--fondo, #1e1f22) 92%, var(--letra, #fff));
  --ev-panel: color-mix(in srgb, var(--fondo, #2a2c30) 84%, var(--letra, #fff));
  --ev-borde: color-mix(in srgb, var(--letra, #fff) 22%, var(--fondo, #000));
  --ev-tinta: var(--letra, #e8e8e8);
  --ev-apagado: color-mix(in srgb, var(--letra, #fff) 55%, var(--fondo, #000));
  --ev-acento: var(--resaltado, #f2c14e);
  --ev-sel: color-mix(in srgb, var(--resaltado, #78aaff) 30%, transparent);
  --ev-regla: color-mix(in srgb, var(--fondo, #26282c) 78%, var(--letra, #fff));
  --ev-regla-tinta: var(--letra, #9aa0a8);
  --ev-regla-raya: color-mix(in srgb, var(--letra, #fff) 40%, var(--fondo, #000));
  --ev-pista: color-mix(in srgb, var(--mensajes, #202226) 70%, var(--fondo, #000));
  --ev-pista-bloq: color-mix(in srgb, var(--mensajes, #1a1b1e) 60%, var(--letra, #000));
  --ev-sub: color-mix(in srgb, var(--mensajes, #1c1d21) 70%, var(--fondo, #000));
}
.ev_ventana.ev_sistema {
  --ev-fondo: var(--w-cara); --ev-panel: var(--w-cara); --ev-borde: var(--w-sombra); --ev-tinta: var(--w-negro);
  --ev-apagado: var(--w-sombra); --ev-acento: var(--w-azul); --ev-sel: color-mix(in srgb, var(--w-azul) 30%, transparent);
  --ev-regla: var(--w-cara); --ev-regla-tinta: var(--w-negro); --ev-regla-raya: var(--w-sombra);
  --ev-pista: var(--w-luz2, var(--w-luz)); --ev-pista-bloq: var(--w-cara); --ev-sub: var(--w-luz2, var(--w-luz));
  --ev-clip-v: #3a6ea5; --ev-clip-a: #2f8f5b;
  font: var(--w-tam, 12px) / 1.25 var(--w-letra, system-ui, sans-serif);
  border: 0;
}
.ev_sistema .ev_btn { background: var(--w-cara); color: var(--w-negro); box-shadow: var(--w-bisel-fino); }
.ev_sistema .ev_btn:hover:not(:disabled) { background: var(--w-cara); }
.ev_sistema .ev_btn.activo { box-shadow: var(--w-bisel-apretado); background: var(--w-luz2, var(--w-cara)); color: var(--w-azul); }
.ev_sistema .ev_btn:disabled { color: var(--w-sombra); opacity: 1; }
.ev_sistema .ev_herramientas, .ev_sistema .ev_transporte { border-color: var(--w-sombra); box-shadow: 0 1px var(--w-luz); }
:root .ev_ventana.ev_sistema .ev_herramientas .ev_herr, :root .ev_ventana.ev_sistema .ev_herramientas .ev_herr > i { color: var(--w-negro) !important; }
:root .ev_ventana.ev_sistema .ev_herramientas .ev_herr:hover:not(:disabled) { background: var(--w-cara); box-shadow: var(--w-bisel-fino); }
:root .ev_ventana.ev_sistema .ev_herramientas .ev_herr.puesto { background: var(--w-luz2, var(--w-cara)); box-shadow: var(--w-bisel-apretado); }
:root .ev_ventana.ev_sistema .ev_herramientas .ev_herr.puesto, :root .ev_ventana.ev_sistema .ev_herramientas .ev_herr.puesto > i { color: var(--w-azul) !important; }
:root .ev_ventana.ev_sistema .ev_herramientas .ev_herr:disabled > i { color: var(--w-sombra) !important; }
:root .ev_ventana.ev_sistema .ev_ajustes .ev_btn, :root .ev_ventana.ev_sistema .ev_ajustes .ev_btn > i { color: var(--w-negro) !important; }
:root .ev_ventana.ev_sistema .ev_ajustes .ev_btn.activo, :root .ev_ventana.ev_sistema .ev_ajustes .ev_btn.activo > i { color: var(--w-azul) !important; }
:root .ev_ventana.ev_sistema .ev_ajustes .ev_btn:disabled > i { color: var(--w-sombra) !important; }
.ev_sistema .ev_reloj { background: #000; color: #00e000; padding: 3px 8px; box-shadow: var(--w-bisel-hundido); font: bold 16px/1 "Courier New", monospace; }
.ev_sistema .ev_cuadros, .ev_sistema .ev_cuadros b, .ev_sistema .ev_cab_nombre, .ev_sistema .ev_aviso, .ev_sistema .ev_nota, .ev_sistema .ev_lado label span { color: var(--w-negro); }
.ev_sistema .ev_lado h4 { color: var(--w-azul); }
.ev_sistema .ev_linea { margin: 2px; box-shadow: var(--w-bisel-hundido); padding: 2px; }
.ev_sistema .ev_cabeceras { background: var(--w-cara); border-right-color: var(--w-sombra); }
.ev_sistema .ev_cab, .ev_sistema .ev_cab_regla { border-bottom-color: var(--w-sombra); }
.ev_sistema .ev_browser { background: var(--w-cara); }
.ev_sistema .ev_browser_lista { background: var(--w-luz); margin: 2px; box-shadow: var(--w-bisel-hundido); }
.ev_sistema .ev_browser_pestanas .ev_btn.activo { background: var(--w-luz2, var(--w-cara)); }
.ev_sistema .ev_browser_item:hover, .ev_sistema .ev_browser_item.elegido { background: var(--w-azul); color: var(--w-luz); }
.ev_sistema .ev_browser_item:hover small, .ev_sistema .ev_browser_item:hover .ev_browser_dura, .ev_sistema .ev_browser_item.elegido .ev_browser_dura { color: var(--w-luz); }
.ev_sistema :is(.ev_browser_buscar, .ev_lado select, .ev_lado input[type=number], .ev_dialogo_cuerpo input, .ev_dialogo_cuerpo select, .ev_anim_elegir) { background: var(--w-luz); color: var(--w-negro); border: 0; box-shadow: var(--w-bisel-hundido); }
.ev_sistema .ev_lado { background: var(--w-cara); border-left: 1px solid var(--w-sombra); }
.ev_sistema .ev_dialogo { background: var(--w-cara); color: var(--w-negro); border: 0; box-shadow: var(--w-bisel-ventana), 3px 3px 0 rgba(0,0,0,.25); padding: 3px; }
.ev_sistema .ev_dialogo_titulo { background: var(--w-azul); color: var(--w-luz); }
.ev_sistema .ev_dialogo_botones .ev_btn { min-width: 72px; box-shadow: var(--w-bisel-boton); }
.ev_sistema .ev_divisor { background: var(--w-cara); }
.ev_sistema .ev_divisor:hover, .ev_sistema .ev_divisor.agarrado { background: var(--w-azul); }
/* (2026-09-30) Con los menús arriba (PizarritOS 8) la franja de herramientas de la hoja quedaba vacía. */
:root:has(.ev_ventana.ev_menus_arriba) #hoja::before { display: none !important; }
/* El multipista: el Browser y el panel del proyecto, uno sobre otro a la izquierda. */
.ev_izquierda { flex: none; display: flex; flex-direction: column; min-height: 0; background: var(--ev-panel); }
.ev_izquierda > .ev_browser { width: auto !important; flex: 1 1 55%; min-height: 120px; }
.ev_lado.ev_lado_abajo { width: auto; flex: 1 1 45%; max-height: none; contain: none; border-left: 0; border-top: 1px solid var(--ev-borde); }
.ev_browser_filtro { display: flex; flex-wrap: wrap; gap: 1px; padding: 2px; border-bottom: 1px solid var(--ev-borde); }
.ev_browser_filtro .ev_btn { flex: 1 1 auto; font-size: 11px; padding: 1px 4px; }
.ev_browser_filtro .ev_btn.activo { background: var(--ev-sel); }
`;

let puesto = false;
export function ponerCssEditorVideo() {
  if (puesto || typeof document === 'undefined') return;
  puesto = true;
  const s = document.createElement('style');
  s.id = 'pz-editor-video';
  s.textContent = CSS_EDITOR_VIDEO;
  // Al comienzo del <head>: así las hojas de los temas, que vienen después, le ganan.
  document.head.insertBefore(s, document.head.firstChild);
}
