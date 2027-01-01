import {execFile} from 'child_process'
import {createServer} from 'http'
import {AddressInfo} from 'net'
import {join} from 'path'
import {promisify} from 'util'

describe('findComment tests', () => {
  // This runs the build, because Jest can't import Octokit. It's an ES module.
  test('fails if the connection drops partway through the comments', async () => {
    const comments = JSON.stringify([
      {
        id: 1,
        node_id: 'tornado',
        body: `Toto, I've a feeling we're not in Kansas anymore.`,
        user: {login: 'dorothy'},
        created_at: '2020-01-01T00:00:00Z'
      }
    ])
    const server = createServer((_, res) => {
      res.writeHead(200, {'Content-Type': 'application/json'})
      res.write(comments.slice(0, comments.length / 2), () => res.destroy())
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

    try {
      await expect(
        promisify(execFile)(
          process.execPath,
          [join(__dirname, '../dist/index.js')],
          {
            env: {
              GITHUB_API_URL: url,
              INPUT_TOKEN: 'token',
              INPUT_REPOSITORY: 'owner/repo',
              'INPUT_ISSUE-NUMBER': '1',
              'INPUT_BODY-INCLUDES': 'Kansas',
              INPUT_DIRECTION: 'first',
              INPUT_NTH: '0'
            }
          }
        )
      ).rejects.toMatchObject({
        code: 1,
        stdout: expect.stringContaining(
          `::error::Failed to read the reply from ${url}/repos/owner/repo/issues/1/comments`
        )
      })
    } finally {
      server.close()
    }
  })

  test('fails if a proxy keeps closing the connection', async () => {
    const proxy = createServer().on('connect', (_, socket) => socket.end())
    await new Promise<void>(resolve => proxy.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`
    // Wait for 1 second instead of 10 minutes.
    const shortenLimit = `
      const wait = setTimeout
      globalThis.setTimeout = (callback, ms, ...args) =>
        wait(callback, ms === 600000 ? 1000 : ms, ...args)
    `

    try {
      await expect(
        promisify(execFile)(
          process.execPath,
          [
            '--import',
            `data:text/javascript,${encodeURIComponent(shortenLimit)}`,
            join(__dirname, '../dist/index.js')
          ],
          {
            env: {
              https_proxy: url,
              INPUT_TOKEN: 'token',
              INPUT_REPOSITORY: 'owner/repo',
              'INPUT_ISSUE-NUMBER': '1',
              'INPUT_BODY-INCLUDES': 'Kansas',
              INPUT_DIRECTION: 'first',
              INPUT_NTH: '0'
            },
            timeout: 10000
          }
        )
      ).rejects.toMatchObject({
        code: 1,
        stdout: expect.stringContaining(
          '::error::No reply from the GitHub API in 10 minutes.'
        )
      })
    } finally {
      proxy.close()
    }
  }, 15000)
})
