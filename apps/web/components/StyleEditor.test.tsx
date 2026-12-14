import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_STYLE_COLORS, HEAT_PRESETS } from '@/lib/styleColors'
import { StyleEditor, type StyleEditorProps } from './StyleEditor'

const pods = [
  { id: 'J', name: 'J pod', color: '#ffffff' },
  { id: 'K', name: 'K pod', color: '#ff6f9a' },
  { id: 'L', name: 'L pod', color: '#b28cff' },
]
const setup = (p: Partial<StyleEditorProps> = {}) => {
  const props: StyleEditorProps = {
    open: true, onClose: vi.fn(), tracks: pods, colors: DEFAULT_STYLE_COLORS,
    onColors: vi.fn(), onTrackColor: vi.fn(), onReset: vi.fn(), ...p,
  }
  render(<StyleEditor {...props} />)
  return props
}

describe('StyleEditor', () => {
  it('is titled Edit Styles', () => {
    setup()
    expect(screen.getByRole('dialog', { name: 'Edit Styles' })).toBeInTheDocument()
  })

  it("shows a path colour for each of the source's own tracks", () => {
    const p = setup()
    for (const n of ['J pod', 'K pod', 'L pod']) expect(screen.getByLabelText(`${n} path colour`)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('K pod path colour'), { target: { value: '#00ff00' } })
    expect(p.onTrackColor).toHaveBeenCalledWith('K', '#00ff00')
  })

  it('shows one path colour for a source with a single track, and a note when there is no path', () => {
    setup({ tracks: [{ id: 'G', name: 'Path', color: '#4fd1c5' }] })
    expect(screen.getByLabelText('Path path colour')).toBeInTheDocument()
    expect(screen.queryByLabelText('J pod path colour')).not.toBeInTheDocument()
  })

  it('notes a source with no path data', () => {
    setup({ tracks: [] })
    expect(screen.getByText('This subscription has no path data.')).toBeInTheDocument()
  })

  it('changes a heat colour, applies a preset, and a dot colour', () => {
    const p = setup()
    fireEvent.change(screen.getByLabelText('Heat map, Mid colour'), { target: { value: '#ff0000' } })
    expect(p.onColors).toHaveBeenLastCalledWith({ ...DEFAULT_STYLE_COLORS, heat: { ...DEFAULT_STYLE_COLORS.heat, mid: '#ff0000' } })
    expect(screen.getByRole('button', { name: 'Blues preset' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Magma preset' }))
    expect(p.onColors).toHaveBeenLastCalledWith({ ...DEFAULT_STYLE_COLORS, heat: HEAT_PRESETS.Magma })
    fireEvent.change(screen.getByLabelText('Summer dots colour'), { target: { value: '#123456' } })
    expect((p.onColors as ReturnType<typeof vi.fn>).mock.lastCall![0].dots[2]).toBe('#123456')
  })

  it('resets, and closes with × or Esc', () => {
    const p = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }))
    expect(p.onReset).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(p.onClose).toHaveBeenCalledTimes(2)
  })
})
