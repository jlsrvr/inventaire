import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { InstallSheet } from './InstallSheet'
import { strings } from '../strings'

describe('InstallSheet', () => {
  it('offers the native install button when the browser has one', () => {
    const onInstall = vi.fn()
    render(<InstallSheet mode="native" onInstall={onInstall} onClose={vi.fn()} />)
    screen.getByRole('button', { name: strings.installAction }).click()
    expect(onInstall).toHaveBeenCalledOnce()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('walks iPhone users through Safari’s share menu', () => {
    render(<InstallSheet mode="ios" onInstall={vi.fn()} onClose={vi.fn()} />)
    expect(screen.queryByRole('button', { name: strings.installAction })).not.toBeInTheDocument()
    for (const step of strings.installIosSteps) expect(screen.getByText(step.title)).toBeInTheDocument()
  })

  it('closes with « Plus tard »', () => {
    const onClose = vi.fn()
    render(<InstallSheet mode="manual" onInstall={vi.fn()} onClose={onClose} />)
    screen.getByRole('button', { name: strings.installLater }).click()
    expect(onClose).toHaveBeenCalled()
  })
})
