import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

const binary = fileURLToPath(new URL('../../target/debug/scena', import.meta.url))
const fixture = fileURLToPath(new URL('../../tests/fixtures/proposal.html', import.meta.url))

test('opens the local review, browses the artifact, and reveals a posted comment', async ({ page }) => {
  const run = mkdtempSync(join(tmpdir(), 'scena-e2e-'))
  const profile = join(run, 'profile')
  const source = join(run, 'proposal.html')
  const cliOptions = {
    encoding: 'utf8' as const,
    env: { ...process.env, SCENA_PROFILE: profile },
    timeout: 20_000,
  }

  try {
    copyFileSync(fixture, source)
    const stdout = execFileSync(binary, ['open', '--no-browser', source], cliOptions)
    const launcher = stdout.split('\n').find(line => line.startsWith('file://'))
    if (!launcher) throw new Error('Scena did not print a file:// launcher')

    await page.goto(launcher)
    await expect(page.getByRole('status')).toHaveText('Ready')

    const preview = page.frameLocator('iframe[title="Artifact preview"]')
    const replicate = preview.getByRole('button', { name: '1. Replicate' })
    const cutover = preview.getByRole('button', { name: '2. Cut over' })
    await cutover.click()
    await expect(cutover).toHaveAttribute('aria-pressed', 'true')
    await expect(preview.getByText('Route new traffic to the replacement service.')).toBeVisible()
    await replicate.click()

    await page.getByRole('button', { name: 'Inspect' }).click()
    await cutover.click()
    await expect(replicate).toHaveAttribute('aria-pressed', 'true')

    const comment = 'Where do we check whether it is safe to switch traffic?'
    await page.getByRole('textbox', { name: 'Comment', exact: true }).fill(comment)
    await page.getByRole('button', { name: 'Post comment' }).click()
    const thread = page.getByRole('article').filter({ hasText: comment })
    await expect(thread.getByRole('heading', { name: /2\. Cut over/ })).toBeVisible()
    await thread.getByRole('button', { name: 'Reveal' }).click()
    await expect(thread.getByText('Attached', { exact: true })).toBeVisible()
    await expect(replicate).toHaveAttribute('aria-pressed', 'true')
  } finally {
    if (existsSync(join(profile, 'owner.json'))) execFileSync(binary, ['stop'], cliOptions)
    rmSync(run, { recursive: true, force: true })
  }
})
