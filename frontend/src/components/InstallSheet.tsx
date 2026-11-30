import { strings } from '../strings'
import type { InstallMode } from '../hooks/useInstall'
import { PrimaryButton } from './ui/PrimaryButton'
import { Sheet } from './ui/Sheet'

/**
 * « Installer l'application »: the native install dialog where the browser has
 * one (Chromium), otherwise the steps to add it to the home screen by hand.
 */
export function InstallSheet({
  mode,
  onInstall,
  onClose,
}: {
  mode: InstallMode
  onInstall: () => void
  onClose: () => void
}) {
  const steps = mode === 'ios' ? strings.installIosSteps : mode === 'manual' ? strings.installManualSteps : []
  return (
    <Sheet title={strings.installTitle} onClose={onClose}>
      <p className="m-0 text-base leading-[1.4] font-medium">{strings.installWhy}</p>
      {steps.length > 0 && (
        <ol className="m-0 flex list-none flex-col p-0">
          {steps.map((step, i) => (
            <li key={step.title} className="flex gap-3 border-b border-divider py-2.5 last:border-b-0">
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-extrabold text-on-primary"
              >
                {i + 1}
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="text-base font-bold">{step.title}</span>
                <span className="text-sm leading-[1.4] font-medium text-text-muted">{step.body}</span>
              </div>
            </li>
          ))}
        </ol>
      )}
      {mode === 'native' ? (
        <PrimaryButton onClick={onInstall}>{strings.installAction}</PrimaryButton>
      ) : null}
      <button type="button" className="h-11 font-bold text-primary-dark" onClick={onClose}>
        {strings.installLater}
      </button>
    </Sheet>
  )
}
