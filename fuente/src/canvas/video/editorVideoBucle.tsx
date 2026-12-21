// PIZARRITA EDIT PRO, EL BUCLE y la casetera de la onda (salió de EditorVideo.tsx el 2026-10-05).

import type * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { tr } from '../../traducir';
import { PreviaVideo } from './previaVideo';
import {
  largoProyecto
} from './montajeVideo';
import type { Proyecto } from './montajeVideo';
import { colorDe, inicialesDe } from './montajeVivo';
import { ZOOM_MAX, fmtMilis } from './editorVideoComun';
import { Rango } from './editorVideoComun';
import type { Presente } from './montajeVivo';

export interface EntraBucleEditor {
  pr: Proyecto;
  sonando: boolean;
  sel: Rango | null;
  cursor: number;
  motor: React.MutableRefObject<PreviaVideo | null>;
  tomasRef: React.MutableRefObject<boolean>;
  vueltasRef: React.MutableRefObject<number[]>;
  casetera: boolean;
  irA: (t: number) => void;
  grabandoPista: boolean;
  puede: boolean;
  grabarEnPista: () => Promise<void>;
  presentes: Map<number, Presente>;
  zoom: number | null;
  cambiarZoom: (k: number | null) => void;
  pps: number;
}

export function useBucleEditor(p: EntraBucleEditor) {
  const { pr, sonando, sel, cursor, motor, tomasRef, vueltasRef, casetera, irA, grabandoPista, puede, grabarEnPista, presentes, zoom, cambiarZoom, pps } = p;
  const [enBucle, setEnBucle] = useState(false);
  const sonabaRef = useRef(false);
  useEffect(() => {
    const L = largoProyecto(pr);
    if (enBucle && sonando && sel && cursor >= sel.b - 0.005) {
      motor.current?.ir(sel.a);
      if (tomasRef.current) vueltasRef.current.push(performance.now());
    }
    if (enBucle && !sonando && sonabaRef.current && !sel && L > 0.2 && cursor >= L - 0.05) {
      motor.current?.ir(0);
      motor.current?.sonar();
    }
    sonabaRef.current = sonando;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, sonando]);
  const tocarEnBucle = () => {
    if (sonando && enBucle) {
      setEnBucle(false);
      motor.current?.parar();
      return;
    }
    setEnBucle(true);
    if (sonando) return;
    if (sel) motor.current?.ir(sel.a);
    else if (cursor >= largoProyecto(pr) - 0.05) motor.current?.ir(0);
    motor.current?.sonar();
  };
  const caseteraOnda = (
    <div className={`ev_casetera_onda ps_pie ps_cara_cooledit${casetera ? '' : ' ev_casetera_arriba'}`}>
      <div className="ps_casetera">
        <button type="button" className="ps_btn" title={tr('ev_alcomienzo', 'Al comienzo')} onClick={() => irA(0)}>
          <i className="bi bi-skip-start-fill" aria-hidden="true"></i>
        </button>
        <button
          type="button"
          className="ps_btn"
          title={tr('detener', 'Detener')}
          onClick={() => {
            setEnBucle(false);
            motor.current?.parar();
            irA(sel ? sel.a : 0);
          }}
        >
          <i className="bi bi-stop-fill" aria-hidden="true"></i>
        </button>
        <button
          type="button"
          className={`ps_btn ps_play${sonando && !enBucle ? ' activo' : ''}`}
          title={sonando ? tr('pausa', 'Pausa') : tr('reproducir', 'Reproducir')}
          onClick={() => {
            setEnBucle(false);
            if (sonando) motor.current?.parar();
            else motor.current?.sonar();
          }}
        >
          <i className={`bi ${sonando ? 'bi-pause-fill' : 'bi-play-fill'}`} aria-hidden="true"></i>
        </button>
        <button type="button" className={`ps_btn${sonando && enBucle ? ' activo' : ''}`} title={sel ? tr('ps_bucle_sel', 'Reproducir lo elegido en bucle') : tr('ps_bucle', 'Reproducir en bucle')} onClick={tocarEnBucle}>
          <i className="bi bi-repeat" aria-hidden="true"></i>
        </button>
        <button
          type="button"
          className={`ps_btn ps_grabar${grabandoPista ? ' activo' : ''}`}
          title={grabandoPista ? tr('ev_grabar_parar', 'Terminar de grabar') : tr('ev_grabar_pista', 'Grabar desde el cabezal')}
          disabled={!puede}
          onClick={() => void grabarEnPista()}
        >
          <i className="bi bi-record-fill" aria-hidden="true"></i>
        </button>
        <button type="button" className="ps_btn" title={tr('ev_alfinal', 'Al final')} onClick={() => irA(largoProyecto(pr))}>
          <i className="bi bi-skip-end-fill" aria-hidden="true"></i>
        </button>
      </div>
      <span className="ev_reloj ps_reloj">{fmtMilis(cursor)}</span>
      <span className="ev_cuadros">
        <span>
          {tr('ps_elegido', 'Elegido')} <b>{sel ? fmtMilis(sel.a) : '—'}</b> → <b>{sel ? fmtMilis(sel.b) : '—'}</b> ({sel ? fmtMilis(sel.b - sel.a) : '—'})
        </span>
        <span>
          {tr('ev_total', 'Total')} <b>{fmtMilis(largoProyecto(pr))}</b>
        </span>
      </span>
      {presentes.size > 0 && (
        <span className="ev_presentes">
          {[...presentes.values()].map((x) => (
            <span key={x.pid} className="ev_presente" style={{ background: colorDe(x.pid) }} title={x.nombre || tr('ev_anonimo', 'Alguien sin cuenta')}>
              {inicialesDe(x.nombre)}
            </span>
          ))}
        </span>
      )}
      <span className="ev_espacio" />
      <div className="ps_zoom">
        <button type="button" className="ps_btn" title={tr('alejar', 'Alejar')} disabled={zoom === null} onClick={() => cambiarZoom(0.5)}>
          <i className="bi bi-zoom-out" aria-hidden="true"></i>
        </button>
        <button type="button" className="ps_btn" title={tr('acercar', 'Acercar')} disabled={pps >= ZOOM_MAX} onClick={() => cambiarZoom(2)}>
          <i className="bi bi-zoom-in" aria-hidden="true"></i>
        </button>
        <button type="button" className="ps_btn" title={tr('verTodo', 'Ver todo')} disabled={zoom === null} onClick={() => cambiarZoom(null)}>
          <i className="bi bi-arrows-angle-expand" aria-hidden="true"></i>
        </button>
      </div>
    </div>
  );
  return { setEnBucle, tocarEnBucle, caseteraOnda };
}
