import { useState } from 'react';
import type { CustomTopic } from '../types';
import { Modal } from './Modal';

const FIELDS: [keyof CustomTopic, string, string][] = [
  ['role', 'Role', 'e.g. French conversation partner'],
  ['tone', 'Tone', 'e.g. Warm, direct'],
  ['audience', 'Audience', 'e.g. First-year students'],
  ['constraints', 'Constraints', 'e.g. No jargon; answer in French'],
];

export function CustomFields({ value, onChange }: { value: CustomTopic; onChange: (v: CustomTopic) => void }) {
  return (
    <div className="fields">
      {FIELDS.map(([key, label, hint]) => (
        <label key={key}>{label}
          <input dir="auto" value={value[key]} placeholder={hint} maxLength={400} onChange={(e) => onChange({ ...value, [key]: e.target.value })} />
        </label>
      ))}
    </div>
  );
}

export function CustomTopicDialog({ custom, onSave, onClose }: {
  custom: CustomTopic; onSave: (custom: CustomTopic) => void; onClose: () => void;
}) {
  const [fields, setFields] = useState(custom);
  return (
    <Modal title="Custom topic" onClose={onClose}>
      <CustomFields value={fields} onChange={setFields} />
      <div className="row end">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!fields.role.trim()} onClick={() => onSave(fields)}>Use topic</button>
      </div>
    </Modal>
  );
}
