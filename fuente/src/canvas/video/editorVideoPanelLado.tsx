// PIZARRITA EDIT PRO, EL PANEL DEL LADO (lo del clip, el título o el subtítulo elegido)
// (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { tr } from '../../traducir';
import { fmtFino } from '../comun/tiempo';
import {
  EFECTOS_AUDIO,
  finClip,
  largoClip,
  largoProyecto,
  estadoMov
} from './montajeVideo';
import type { Clip, Movimiento, Efecto, Pista, Proyecto, TipoEfecto, Titulo } from './montajeVideo';
import { nombreEfecto, nombreTransicion, SIN_PREVIA, CAJAS, cajaClave, FORMAS, par, Tamanos, Dialogo } from './editorVideoComun';
import { Rango } from './editorVideoComun';
import type { Subtitulo, EstadoMov } from './montajeVideo';
import type { FuenteComun } from '../../fuentesComunes';

export interface EntraPanelLadoEditor {
  modoAudio: boolean;
  tam: Tamanos;
  subElegido: Subtitulo | null;
  puede: boolean;
  cambiarSub: (id: string, patch: Partial<Subtitulo>) => void;
  quitarSub: (id: string) => void;
  ce: { clip: Clip; pista: Pista; } | null;
  cambiarDuracion: (v: number) => void;
  escribirTitulo: (id?: string | undefined) => boolean;
  editarDibujo: (c: Clip) => void;
  cambiarTitulo: (patch: Partial<Titulo>) => void;
  fuentesComunes: FuenteComun[];
  cambiarClip: (f: (c: Clip) => Clip) => void;
  tlCabezal: (c: Clip) => number;
  cabezalEnClip: boolean;
  puedeMover: boolean;
  ponerEnCabezal: (cambio: Partial<EstadoMov> & { suave?: 1 | undefined; }) => void;
  cambiarMov: (f: (m: Movimiento | undefined, c: Clip) => Movimiento | undefined) => void;
  irA: (t: number) => void;
  cambiarPista: (id: string, patch: Partial<Pista>) => void;
  setDialogo: React.Dispatch<React.SetStateAction<Dialogo>>;
  sel: Rango | null;
  pr: Proyecto;
  cambiarCuadro: (c: { w: number; h: number; } | null) => void;
  salida: { w: number; h: number; };
  fpsSalida: number;
}

export function armarPanelLado(p: EntraPanelLadoEditor) {
  const { modoAudio, tam, subElegido, puede, cambiarSub, quitarSub, ce, cambiarDuracion, escribirTitulo, editarDibujo, cambiarTitulo, fuentesComunes, cambiarClip, tlCabezal, cabezalEnClip, puedeMover, ponerEnCabezal, cambiarMov, irA, cambiarPista, setDialogo, sel, pr, cambiarCuadro, salida, fpsSalida } = p;
  const panelLado = (
          <div className={`ev_lado${modoAudio ? ' ev_lado_abajo' : ''}`} style={modoAudio ? undefined : { width: tam.lado }}>
            {subElegido ? (
              <>
                <h4>{tr('ev_subtitulo', 'Subtítulo')}</h4>
                <div className="ev_nota">
                  {fmtFino(subElegido.en)} → {fmtFino(subElegido.fin)}
                </div>
                <textarea
                  className="ev_sub_texto"
                  rows={3}
                  value={subElegido.s}
                  disabled={!puede}
                  placeholder={tr('ev_sub_escribir', 'Lo que se dice…')}
                  style={{ width: '100%', background: 'var(--ev-fondo)', color: 'var(--ev-tinta)', border: '1px solid var(--ev-borde)', font: 'inherit' }}
                  onChange={(e) => cambiarSub(subElegido.id, { s: e.target.value })}
                />
                <label>
                  <span>{tr('ev_dura', 'Dura')}</span>
                  <input
                    key={`${subElegido.id}-${(subElegido.fin - subElegido.en).toFixed(2)}`}
                    type="number"
                    min={0.2}
                    step={0.5}
                    defaultValue={Math.round((subElegido.fin - subElegido.en) * 100) / 100}
                    disabled={!puede}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    onBlur={(e) => {
                      const v = Number(e.target.value.replace(',', '.'));
                      if (v >= 0.2) cambiarSub(subElegido.id, { fin: Math.round((subElegido.en + v) * 1000) / 1000 });
                    }}
                  />
                  s
                </label>
                <button type="button" className="ev_btn" disabled={!puede} onClick={() => quitarSub(subElegido.id)}>
                  × {tr('ev_sub_quitar', 'Quitar el subtítulo')}
                </button>
              </>
            ) : ce ? (
              <>
                <h4>{ce.pista.tipo === 'video' ? tr('ev_clipvideo', 'Clip de video') : tr('ev_clipaudio', 'Clip de audio')}</h4>
                <div className="ev_nota">
                  {fmtFino(ce.clip.en)} → {fmtFino(finClip(ce.clip))}
                </div>
                <label title={tr('ev_dura_ayuda', 'Cuánto dura el clip (un video no más que su archivo)')}>
                  <span>{tr('ev_dura', 'Dura')}</span>
                  <input
                    key={`${ce.clip.id}-${largoClip(ce.clip).toFixed(2)}`}
                    type="number"
                    min={0.1}
                    step={0.5}
                    defaultValue={Math.round(largoClip(ce.clip) * 100) / 100}
                    disabled={!puede || ce.pista.bloq === 1}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    onBlur={(e) => {
                      const v = Number(e.target.value.replace(',', '.'));
                      if (v > 0 && Math.abs(v - largoClip(ce.clip)) > 0.005) cambiarDuracion(v);
                    }}
                  />
                  s
                </label>
                {ce.clip.texto && puede && (
                  <button type="button" className="ev_btn" onClick={() => escribirTitulo(ce.clip.id)}>
                    ✎ {tr('ev_escribir_visor', 'Escribir en el visor')}
                  </button>
                )}
                {ce.clip.dibujo && puede && (
                  <button type="button" className="ev_btn" onClick={() => editarDibujo(ce.clip)}>
                    ✎ {tr('ev_dibujo_editar2', 'Dibujar en el visor')}
                  </button>
                )}
                {ce.clip.texto && (
                  <>
                    <textarea
                      rows={3}
                      value={ce.clip.texto.s}
                      disabled={!puede}
                      style={{ width: '100%', background: 'var(--ev-fondo)', color: 'var(--ev-tinta)', border: '1px solid var(--ev-borde)', font: 'inherit' }}
                      onChange={(e) => cambiarTitulo({ s: e.target.value })}
                    />
                    <label>
                      <span>{tr('ev_tamano', 'Tamaño')}</span>
                      <input type="range" min={3} max={25} value={Math.round((ce.clip.texto.tam ?? 0.08) * 100)} disabled={!puede} onChange={(e) => cambiarTitulo({ tam: Number(e.target.value) / 100 })} />
                    </label>
                    <label>
                      <span>{tr('ev_color', 'Color')}</span>
                      <input type="color" value={ce.clip.texto.color || '#ffffff'} disabled={!puede} onChange={(e) => cambiarTitulo({ color: e.target.value })} />
                    </label>
                    <label>
                      <span>{tr('ev_lugar', 'Lugar')}</span>
                      <select value={ce.clip.texto.donde || 'abajo'} disabled={!puede} onChange={(e) => cambiarTitulo({ donde: e.target.value as Titulo['donde'] })}>
                        <option value="arriba">{tr('ev_arriba', 'Arriba')}</option>
                        <option value="centro">{tr('ev_centro', 'Al centro')}</option>
                        <option value="abajo">{tr('ev_abajo', 'Abajo')}</option>
                      </select>
                    </label>
                    <label>
                      <span>{tr('ev_confondo', 'Con fondo')}</span>
                      <input type="checkbox" checked={!!ce.clip.texto.fondo} disabled={!puede} onChange={(e) => cambiarTitulo({ fondo: e.target.checked ? 1 : undefined })} />
                    </label>
                    <label>
                      <span>{tr('ev_contorno', 'Contorno')}</span>
                      <input type="checkbox" checked={!!ce.clip.texto.contorno} disabled={!puede} onChange={(e) => cambiarTitulo({ contorno: e.target.checked ? '#000000' : undefined })} />
                      {ce.clip.texto.contorno && <input type="color" value={ce.clip.texto.contorno} disabled={!puede} onChange={(e) => cambiarTitulo({ contorno: e.target.value })} />}
                    </label>
                    {!ce.clip.texto.fondo && (
                      <label>
                        <span>{tr('ev_sombra', 'Sombra')}</span>
                        <input type="checkbox" checked={ce.clip.texto.sombra !== 0} disabled={!puede} onChange={(e) => cambiarTitulo({ sombra: e.target.checked ? undefined : 0 })} />
                      </label>
                    )}
                    <label>
                      <span>{tr('fuenteTexto', 'Fuente')}</span>
                      <select value={ce.clip.texto.fuente || 0} disabled={!puede} onChange={(e) => cambiarTitulo({ fuente: Number(e.target.value) || undefined })}>
                        <option value={0}>{tr('fuenteDelTema', 'La de siempre')}</option>
                        {fuentesComunes.map((f) => (
                          <option key={f.fuente} value={f.fuente}>
                            {f.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="ev_titulo_letra" style={{ display: 'flex', gap: 3, flexWrap: 'wrap', margin: '3px 0' }}>
                      <button type="button" className={`ev_btn${ce.clip.texto.negrita !== 0 ? ' activo' : ''}`} title={tr('negrita', 'Negrita')} disabled={!puede} onClick={() => cambiarTitulo({ negrita: ce.clip.texto?.negrita === 0 ? undefined : 0 })}>
                        <b>N</b>
                      </button>
                      <button type="button" className={`ev_btn${ce.clip.texto.cursiva ? ' activo' : ''}`} title={tr('cursiva', 'Cursiva')} disabled={!puede} onClick={() => cambiarTitulo({ cursiva: ce.clip.texto?.cursiva ? undefined : 1 })}>
                        <i>K</i>
                      </button>
                      <button type="button" className={`ev_btn${ce.clip.texto.subrayado ? ' activo' : ''}`} title={tr('subrayado', 'Subrayado')} disabled={!puede} onClick={() => cambiarTitulo({ subrayado: ce.clip.texto?.subrayado ? undefined : 1 })}>
                        <u>S</u>
                      </button>
                      {(['izquierda', 'centro', 'derecha'] as const).map((al) => (
                        <button
                          key={al}
                          type="button"
                          className={`ev_btn${(ce.clip.texto?.alinear || 'centro') === al ? ' activo' : ''}`}
                          title={al === 'izquierda' ? tr('alinearIzquierda', 'Alinear a la izquierda') : al === 'derecha' ? tr('alinearDerecha', 'Alinear a la derecha') : tr('centrar', 'Centrar')}
                          disabled={!puede}
                          onClick={() => cambiarTitulo({ alinear: al === 'centro' ? undefined : al })}
                        >
                          <i className={`bi bi-text-${al === 'izquierda' ? 'left' : al === 'derecha' ? 'right' : 'center'}`}></i>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <label>
                  <span>{tr('ev_volumen_c', 'Volumen')}</span>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    value={Math.round((ce.clip.vol ?? 1) * 100)}
                    disabled={!puede}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      cambiarClip((c) => {
                        const n: Clip = { ...c, vol: v };
                        if (Math.abs(v - 1) < 0.001) delete n.vol;
                        return n;
                      });
                    }}
                  />
                </label>
                {ce.pista.tipo === 'video' && (
                  <>
                    <label>
                      <span>{tr('ev_opacidad', 'Opacidad')}</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round((ce.clip.op ?? 1) * 100)}
                        disabled={!puede}
                        onChange={(e) => {
                          const v = Number(e.target.value) / 100;
                          cambiarClip((c) => {
                            const n: Clip = { ...c, op: v };
                            if (v >= 0.999) delete n.op;
                            return n;
                          });
                        }}
                      />
                    </label>
                    {ce.clip.animacion && (
                      <>
                        <label className="ev_check">
                          <input
                            type="checkbox"
                            checked={!ce.clip.animacion.sinBucle}
                            disabled={!puede}
                            onChange={(e) =>
                              cambiarClip((c) => {
                                if (!c.animacion) return c;
                                const a = { ...c.animacion };
                                if (e.target.checked) delete a.sinBucle;
                                else a.sinBucle = 1;
                                return { ...c, animacion: a };
                              })
                            }
                          />
                          <span>{tr('ev_animacion_bucle', 'Repetir')}</span>
                        </label>
                        <label className="ev_check">
                          <input
                            type="checkbox"
                            checked={!ce.clip.animacion.conFondo}
                            disabled={!puede}
                            onChange={(e) =>
                              cambiarClip((c) => {
                                if (!c.animacion) return c;
                                const a = { ...c.animacion };
                                if (e.target.checked) delete a.conFondo;
                                else a.conFondo = 1;
                                return { ...c, animacion: a };
                              })
                            }
                          />
                          <span>{tr('ev_animacion_transparente', 'Fondo transparente')}</span>
                        </label>
                      </>
                    )}
                    <label>
                      <span>{tr('ev_donde', 'Dónde se ve')}</span>
                      <select
                        value={cajaClave(ce.clip)}
                        disabled={!puede}
                        onChange={(e) => {
                          const k = CAJAS.find((x) => x.clave === e.target.value);
                          cambiarClip((c) => {
                            const n = { ...c };
                            if (k?.caja) n.caja = k.caja;
                            else delete n.caja;
                            return n;
                          });
                        }}
                      >
                        {CAJAS.map((k) => (
                          <option key={k.clave} value={k.clave}>
                            {tr(k.texto[0], k.texto[1])}
                          </option>
                        ))}
                        {cajaClave(ce.clip) === 'otra' && <option value="otra">…</option>}
                      </select>
                    </label>
                    {!ce.clip.texto && (
                      <div className="ev_ajustes">
                        {(
                          [
                            [undefined, 'bi-aspect-ratio', tr('ev_aj_encajar', 'Encajar: entero, con franjas si es de otra forma')],
                            ['llenar', 'bi-arrows-fullscreen', tr('ev_aj_llenar', 'Llenar: cubre todo el lugar, recortando los bordes que sobran')],
                            ['real', 'bi-1-square', tr('ev_aj_real', 'Tamaño real: un píxel del archivo por uno del video')],
                          ] as const
                        ).map(([aj, icono, texto]) => (
                          <button
                            key={icono}
                            type="button"
                            className={`ev_btn${ce.clip.ajuste === aj ? ' activo' : ''}`}
                            title={texto}
                            disabled={!puede}
                            onClick={() =>
                              cambiarClip((c) => {
                                const n = { ...c };
                                if (aj) n.ajuste = aj;
                                else delete n.ajuste;
                                return n;
                              })
                            }
                          >
                            <i className={`bi ${icono}`}></i>
                          </button>
                        ))}
                        <button
                          type="button"
                          className="ev_btn"
                          title={tr('ev_aj_centrar', 'Centrar: al medio del cuadro, sin cambiar su tamaño')}
                          disabled={!puede || (!ce.clip.caja && !ce.clip.mov?.p.some((q) => q.x || q.y))}
                          onClick={() =>
                            cambiarClip((c) => {
                              const n = { ...c };
                              if (c.caja) n.caja = { ...c.caja, x: Math.round(((1 - c.caja.w) / 2) * 1000) / 1000, y: Math.round(((1 - c.caja.h) / 2) * 1000) / 1000 };
                              if (c.mov) n.mov = { ...c.mov, p: c.mov.p.map((q) => ({ ...q, x: 0, y: 0 })) };
                              return n;
                            })
                          }
                        >
                          <i className="bi bi-align-center"></i>
                        </button>
                      </div>
                    )}
                  </>
                )}
                {ce.pista.tipo === 'video' && (
                  <>
                    <h4>{tr('ev_mov', 'Movimiento')}</h4>
                    {(() => {
                      const tl = tlCabezal(ce.clip);
                      const e = estadoMov(ce.clip.mov, tl);
                      const aqui = ce.clip.mov?.p.find((q) => Math.abs(q.t - tl) < 0.02);
                      return (
                        <>
                          <div className="ev_nota">
                            {!cabezalEnClip
                              ? tr('ev_mov_cabezal', 'Llevar el cabezal adentro del clip para ponerle puntos.')
                              : ce.clip.mov
                                ? tr('ev_mov_ayuda2', 'En el cabezal: arrastrar el clip en el visor lo corre; las barras cambian tamaño, giro y opacidad. Cada cambio queda como punto clave en ese instante.')
                                : tr('ev_mov_ayuda', 'Sin movimiento. Con el cabezal adentro del clip, arrastrar el clip en el visor (o mover una barra) pone un punto clave; en otro instante, otro punto: el clip va de uno al otro.')}
                          </div>
                          <label>
                            <span>{tr('ev_mov_tam', 'Tamaño')}</span>
                            <input type="range" min={5} max={400} value={Math.round(e.s * 100)} disabled={!puedeMover} onChange={(ev) => ponerEnCabezal({ s: Number(ev.target.value) / 100 })} />
                          </label>
                          <label>
                            <span>{tr('ev_mov_giro', 'Giro')}</span>
                            <input type="range" min={-360} max={360} value={Math.round(e.r)} disabled={!puedeMover} onChange={(ev) => ponerEnCabezal({ r: Number(ev.target.value) })} />
                          </label>
                          <label>
                            <span>{tr('ev_mov_opacidad', 'Opacidad')}</span>
                            <input type="range" min={0} max={100} value={Math.round(e.o * 100)} disabled={!puedeMover} onChange={(ev) => ponerEnCabezal({ o: Number(ev.target.value) / 100 })} />
                          </label>
                          {aqui && (
                            <label title={tr('ev_mov_suave_ayuda', 'El tramo que llega a este punto arranca y frena de a poco, en vez de ir parejo.')}>
                              <span>{tr('ev_mov_suave', 'Llegar suave')}</span>
                              <input type="checkbox" checked={!!aqui.suave} disabled={!puede} onChange={(ev) => ponerEnCabezal({ suave: ev.target.checked ? 1 : undefined })} />
                            </label>
                          )}
                          {ce.clip.mov && (
                            <label title={tr('ev_mov_curvo_ayuda', 'El camino pasa por los puntos en curva, en vez de ir en línea recta de uno a otro.')}>
                              <span>{tr('ev_mov_curvo', 'Camino curvo')}</span>
                              <input
                                type="checkbox"
                                checked={!!ce.clip.mov.curvo}
                                disabled={!puede}
                                onChange={(ev) =>
                                  cambiarMov((m) => {
                                    if (!m) return m;
                                    const n: Movimiento = { ...m };
                                    if (ev.target.checked) n.curvo = 1;
                                    else delete n.curvo;
                                    return n;
                                  })
                                }
                              />
                            </label>
                          )}
                          {(ce.clip.mov?.p || []).map((q, j) => (
                            <div className="ev_efecto" key={j}>
                              <button type="button" className="ev_btn" title={tr('ev_mov_ir', 'Ir a este punto')} onClick={() => irA(ce.clip.en + q.t)}>
                                ◆ {fmtFino(q.t)}
                              </button>
                              <span className="ev_nota">
                                {Math.round(q.s * 100)}% {Math.round(q.r)}° {Math.round(q.o * 100)}%{q.suave ? ' ~' : ''}
                              </span>
                              <button
                                type="button"
                                className="ev_btn"
                                title={tr('borrar', 'Borrar')}
                                disabled={!puede}
                                onClick={() => cambiarMov((m) => (m ? { ...m, p: m.p.filter((_x, i) => i !== j) } : m))}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                          {ce.clip.mov && (
                            <button type="button" className="ev_btn" disabled={!puede} onClick={() => cambiarMov(() => undefined)}>
                              {tr('ev_mov_quitar', 'Quitar el movimiento')}
                            </button>
                          )}
                        </>
                      );
                    })()}
                  </>
                )}
                {ce.clip.trans && (
                  <div className="ev_nota">
                    {tr('ev_transicion_c', 'Transición')}: <b>{nombreTransicion(ce.clip.trans.t)}</b> ({ce.clip.trans.d.toFixed(2)} s)
                  </div>
                )}
                <h4>{tr('ps_m_efectos', 'Efectos')}</h4>
                {(ce.clip.efectos || []).length === 0 && <div className="ev_nota">{tr('ev_sinefectos', 'Sin efectos. Se agregan desde el menú Efectos; si hay algo elegido, valen solo en ese pedazo.')}</div>}
                {(ce.clip.efectos || []).map((ef, j) => (
                  <div className="ev_efecto" key={j}>
                    <b>{nombreEfecto(ef.t)}</b>
                    <span className="ev_nota">
                      {fmtFino(ef.desde || 0)}
                      {ef.dura !== undefined ? `+${ef.dura.toFixed(2)}` : '…'}
                    </span>
                    {ef.p !== undefined && (
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(ef.p * 100)}
                        disabled={!puede}
                        style={{ width: 50 }}
                        onChange={(e) => {
                          const v = Number(e.target.value) / 100;
                          cambiarClip((c) => ({ ...c, efectos: (c.efectos || []).map((x, i) => (i === j ? { ...x, p: v } : x)) }));
                        }}
                      />
                    )}
                    <button
                      type="button"
                      className="ev_btn"
                      title={tr('borrar', 'Borrar')}
                      disabled={!puede}
                      onClick={() =>
                        cambiarClip((c) => {
                          const efectos = (c.efectos || []).filter((_x, i) => i !== j);
                          const n: Clip = { ...c, efectos };
                          if (!efectos.length) delete n.efectos;
                          return n;
                        })
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}
                {(ce.clip.efectos || []).some((x) => SIN_PREVIA.includes(x.t)) && (
                  <div className="ev_nota">{tr('ev_sinprevia', '* Se ve y se oye solo en el video terminado.')}</div>
                )}
                {/* LA PISTA DEL CLIP: su volumen, su paneo y efectos de sonido para toda la pista. */}
                <h4>{tr('ev_lapista', 'Pista')}</h4>
                <label>
                  <span>{tr('ev_volumen_c', 'Volumen')}</span>
                  <input
                    type="range"
                    min={0}
                    max={125}
                    value={Math.min(125, Math.round((ce.pista.vol ?? 1) * 100))}
                    disabled={!puede}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      cambiarPista(ce.pista.id, { vol: Math.abs(v - 1) < 0.001 ? undefined : v });
                    }}
                  />
                </label>
                <label>
                  <span>{tr('ev_paneo', 'Paneo')}</span>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={Math.round((ce.pista.pan ?? 0) * 100)}
                    disabled={!puede}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      cambiarPista(ce.pista.id, { pan: Math.abs(v) < 0.001 ? undefined : v });
                    }}
                  />
                </label>
                <label>
                  <span>{tr('ev_eq_c', 'Ecualizador')}</span>
                  <button type="button" className={`ev_btn${ce.pista.eq ? ' activo' : ''}`} disabled={!puede} onClick={() => setDialogo({ tipo: 'eq', pista: ce.pista.id })}>
                    {ce.pista.eq ? tr('ev_eq_on', 'Puesto…') : tr('ev_eq_off', 'Poner…')}
                  </button>
                </label>
                <label title={tr('ev_baja_ayuda', 'Esta pista (la música) baja sola mientras suena lo de las otras pistas (la voz).')}>
                  <span>{tr('ev_baja_c', 'Bajar con la voz')}</span>
                  <input
                    type="checkbox"
                    checked={!!ce.pista.baja}
                    disabled={!puede}
                    onChange={(e) => cambiarPista(ce.pista.id, { baja: e.target.checked ? 0.6 : undefined })}
                  />
                </label>
                {!!ce.pista.baja && (
                  <label>
                    <span>{tr('ev_baja_cuanto', 'Cuánto baja')}</span>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round(ce.pista.baja * 100)}
                      disabled={!puede}
                      onChange={(e) => cambiarPista(ce.pista.id, { baja: Number(e.target.value) / 100 })}
                    />
                  </label>
                )}
                {ce.clip.curva && (
                  <div className="ev_nota">
                    {tr('ev_curva_c', 'Curva de volumen')}: {ce.clip.curva.length} {tr('ev_puntos', 'puntos')}
                  </div>
                )}
                {(ce.pista.efectos || []).map((ef, j) => (
                  <div className="ev_efecto" key={j}>
                    <b>{nombreEfecto(ef.t)}{SIN_PREVIA.includes(ef.t) ? ' *' : ''}</b>
                    <span className="ev_nota">{ef.desde !== undefined || ef.dura !== undefined ? `${fmtFino(ef.desde || 0)}+${(ef.dura ?? 0).toFixed(2)}` : tr('ev_todalapista', 'toda la pista')}</span>
                    <button
                      type="button"
                      className="ev_btn"
                      title={tr('borrar', 'Borrar')}
                      disabled={!puede}
                      onClick={() => {
                        const efectos = (ce.pista.efectos || []).filter((_x, i) => i !== j);
                        cambiarPista(ce.pista.id, { efectos: efectos.length ? efectos : undefined });
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
                <label>
                  <span>{tr('ev_efectopista', 'Efecto de sonido en la pista')}</span>
                  <select
                    value=""
                    disabled={!puede}
                    onChange={(e) => {
                      const t = e.target.value as TipoEfecto;
                      // Con algo elegido, solo en ese tramo de la línea; si no, en toda la pista.
                      const nuevo: Efecto = sel && sel.b - sel.a > 0.05 ? { t, desde: Math.round(sel.a * 1000) / 1000, dura: Math.round((sel.b - sel.a) * 1000) / 1000 } : { t };
                      if (t) cambiarPista(ce.pista.id, { efectos: [...(ce.pista.efectos || []), nuevo] });
                    }}
                  >
                    <option value="">+</option>
                    {EFECTOS_AUDIO.map((t) => (
                      <option key={t} value={t}>
                        {nombreEfecto(t)}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <>
                <h4>{tr('ev_proyecto', 'Proyecto')}</h4>
                {modoAudio ? (
                  <div className="ev_nota ev_proyecto_nota">
                    {`${pr.pistas.length} ${tr('ev_pistas_n', 'pistas')} · ${tr('ev_dura_total', 'dura')} ${fmtFino(largoProyecto(pr))}`}
                  </div>
                ) : (
                <>
                <label>
                  <span>{tr('ev_forma', 'Forma')}</span>
                  <select
                    className="ev_forma"
                    value={!pr.cuadro ? 'primero' : FORMAS.find((f) => f.w === par(pr.cuadro!.w) && f.h === par(pr.cuadro!.h))?.clave || 'otra'}
                    disabled={!puede}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === 'primero') cambiarCuadro(null);
                      else if (v === 'otra') cambiarCuadro(salida);
                      else {
                        const f = FORMAS.find((x) => x.clave === v);
                        if (f) cambiarCuadro(f);
                      }
                    }}
                  >
                    <option value="primero">{tr('ev_forma_primero', 'Como el primer clip')}</option>
                    {FORMAS.map((f) => (
                      <option key={f.clave} value={f.clave}>
                        {f.texto}
                      </option>
                    ))}
                    <option value="otra">{tr('ev_forma_otra', 'Otro tamaño')}</option>
                  </select>
                </label>
                <label title={tr('ev_tamano_ayuda', 'Ancho × alto en píxeles; se puede escribir cualquiera')}>
                  <span>{tr('ev_tamano_px', 'Tamaño')}</span>
                  {(['w', 'h'] as const).map((k, i) => (
                    <span key={k} style={{ flex: 'none', color: 'inherit', display: 'contents' }}>
                      {i === 1 && '×'}
                      <input
                        key={`${k}-${salida[k]}`}
                        className={`ev_cuadro_${k}`}
                        type="number"
                        min={16}
                        max={3840}
                        step={2}
                        style={{ width: '5.2em' }}
                        defaultValue={salida[k]}
                        disabled={!puede}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur();
                        }}
                        onBlur={(e) => {
                          const v = Math.round(Number(e.target.value));
                          if (v >= 16 && v !== salida[k]) cambiarCuadro({ ...salida, [k]: v });
                        }}
                      />
                    </span>
                  ))}
                </label>
                <div className="ev_nota ev_proyecto_nota">
                  {`${salida.w} × ${salida.h} · ${Math.round(fpsSalida * 100) / 100} ${tr('ev_cps', 'cuadros por segundo')} · ${tr('ev_dura_total', 'dura')} ${fmtFino(largoProyecto(pr))}`}
                </div>
                </>
                )}
                <h4>{tr('ev_ayuda_t', 'Cómo se usa')}</h4>
                <div className="ev_nota">
                  {modoAudio ? tr(
                    'ev_ayuda_audio',
                    'Arriba de las pistas: A Selección, T Recortar, P Posición, R Rango, B Cuchilla, H Mano, Z Lupa. ● graba desde el cabezal en una pista. Espacio suena. ⌘B divide en el cabezal. En cada clip: los cuadraditos de arriba hacen el desvanecido; la línea amarilla es el volumen (⌥clic pone o saca un punto). M silencia la pista y S la deja sola. ⌘/Ctrl+Espacio o ⇧R graba; Enter vuelve al comienzo; ⌘/Ctrl+⇧L suena en bucle; ⇧C metrónomo; F8 pone una marca; [ y ] saltan de marca en marca. Archivo → Mezclar deja todo en una versión nueva del audio.',
                  ) : tr(
                    'ev_ayuda2',
                    'Las herramientas están arriba de la línea: A Selección, T Recortar, P Posición, R Rango, B Cuchilla, H Mano, Z Lupa, D Lápiz, ⌥T Texto (mantener apretada la tecla la usa mientras dura). La pista Video 1 es la principal: lo que se saca, se recorta o se mueve ahí corre lo que sigue, y lo de las otras pistas va enganchado encima (el eslabón de la barra lo apaga). Espacio o L suena, K para. ⌘B divide en el cabezal. S: skimming. N: imán. ⌥[ y ⌥]: recortar hasta el cabezal. En cada clip: los cuadraditos de arriba, en las puntas, hacen el desvanecido; la línea amarilla es el volumen (se arrastra; ⌥clic pone o saca un punto). ⌘D: fundido cruzado. ⌘R: barra de velocidad. ⇧H: cuadro congelado.',
                  )}
                </div>
              </>
            )}
          </div>
  );
  return { panelLado };
}
