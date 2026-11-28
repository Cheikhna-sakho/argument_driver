import type { StepStateDto } from '@app/shared';

const statusClass = (s: StepStateDto) => {
  if (s.status === 'accepted') return 'pill-accepted';
  if (s.status === 'rejected_justified' || s.status === 'rejected_unjustified') return 'pill-rejected';
  if (s.status === 'suspended') return 'pill-suspended';
  return '';
};

export function StepPills({ steps }: { steps: StepStateDto[] }) {
  const current = steps.find((s) => s.state === 'current');
  return (
    <div className="steps">
      <p className="steps-label">{current ? `Étape ${current.index} sur ${steps.length}` : 'Chaîne terminée'}</p>
      <ol>
        {steps.map((s) => (
          <li
            key={s.id}
            className={`step-pill step-${s.state} ${statusClass(s)}`}
            title={`${s.id} : ${s.premise}`}
          >
            {s.index}
          </li>
        ))}
      </ol>
    </div>
  );
}
