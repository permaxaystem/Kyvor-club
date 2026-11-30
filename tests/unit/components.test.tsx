import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button, Input, ProgressBar, ProgressRing } from '@/components/ui'

describe('componentes base', () => {
  it('Button chama onClick e fica desabilitado em loading', async () => {
    const onClick = vi.fn()
    const { rerender } = render(<Button onClick={onClick}>Salvar</Button>)
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(onClick).toHaveBeenCalledOnce()
    rerender(<Button loading onClick={onClick}>Salvar</Button>)
    expect(screen.getByRole('button', { name: /Salvar/ })).toBeDisabled()
  })

  it('Input associa label e mensagem de erro', () => {
    render(<Input label="Peso" error="Valor inválido" />)
    const input = screen.getByLabelText('Peso')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Valor inválido')
  })

  it('ProgressBar expõe progresso acessível e limita a 100%', () => {
    render(<ProgressBar value={300} max={200} label="Água" />)
    expect(screen.getByRole('progressbar', { name: 'Água' })).toHaveAttribute('aria-valuenow', '100')
  })

  it('ProgressRing calcula percentual', () => {
    render(<ProgressRing value={50} max={200} label="Calorias" />)
    expect(screen.getByRole('progressbar', { name: 'Calorias' })).toHaveAttribute('aria-valuenow', '25')
  })
})
