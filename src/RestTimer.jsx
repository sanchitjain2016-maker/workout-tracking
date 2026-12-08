import React, {useEffect, useState} from 'react';
import {Timer} from 'lucide-react';

export const restDurations = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
export const defaultRestSeconds = 90;

function formatTime(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function Countdown({endsAt, onClear, disabled}) {
  const [now, setNow] = useState(Date.now);
  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000));

  useEffect(() => {
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= endsAt) window.clearInterval(interval);
    };
    const interval = window.setInterval(tick, 250);
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [endsAt]);

  return <div className="rest-countdown">
    <span role="status" className={remaining ? 'sr-only' : 'rest-complete'}>{remaining ? 'Rest timer started' : 'Rest complete'}</span>
    {remaining > 0 && <output role="timer" aria-label="Rest time remaining" aria-live="off">{formatTime(remaining)}</output>}
    <button type="button" className="text-link" onClick={onClear} disabled={disabled}>{remaining ? 'Skip rest' : 'Dismiss rest timer'}</button>
  </div>;
}

export function RestTimer({rest, seconds, onDuration, onClear, disabled}) {
  return <div className="rest-control">
    <label className="rest-duration">
      <Timer size={16} aria-hidden="true"/>
      <span>Rest duration</span>
      <select value={seconds} onChange={(event) => onDuration(Number(event.target.value))} disabled={disabled}>
        {restDurations.map((duration) => <option key={duration} value={duration}>{formatTime(duration)}</option>)}
      </select>
    </label>
    {rest && <Countdown key={rest.endsAt} endsAt={rest.endsAt} onClear={onClear} disabled={disabled}/>}
  </div>;
}
