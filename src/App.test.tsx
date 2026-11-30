import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import App from './App'

describe('App shell', () => {
  it('renders masthead, config panel, monitor and footer', () => {
    const { container } = render(<App />)
    expect(screen.getByText('Ztime')).toBeTruthy()
    expect(screen.getByText('Speedrun Timer Generator')).toBeTruthy()
    expect(screen.getByText(/Frame-accurate MP4 timers, rendered entirely in your browser/)).toBeTruthy()
    expect(screen.getByText('Timer Configuration')).toBeTruthy()
    expect(container.querySelector('canvas[role="img"]')).toBeTruthy()
    expect(screen.getByText(/Ztime — free and open source/)).toBeTruthy()
    expect(screen.getByText('No uploads, no accounts, no tracking.')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Source on GitHub/ }).getAttribute('href')).toBe('https://github.com/Zash60/Ztime')
  })

  it('starts with the live timer preview at zero', () => {
    const { container } = render(<App />)
    expect(container.querySelector('canvas role') === null).toBe(true) // no literal attribute
    expect(container.querySelector('canvas')?.getAttribute('aria-label')).toContain('0:00.000')
  })
})
