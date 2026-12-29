import * as core from '@actions/core'
import {Inputs, findComment} from './find'
import {inspect} from 'util'

/* eslint-disable  @typescript-eslint/no-explicit-any */
// Octokit gives no message when it can't connect to any of a host's addresses.
// The reason for each address is in the AggregateError that caused the failure.
function isBlankConnectionError(
  error: any
): error is {request: {url: string}; cause?: any} {
  return error?.message === '' && !!error.request && !error.response
}

function getErrorMessage(error: unknown): string {
  if (isBlankConnectionError(error)) {
    const reasons = error.cause?.cause?.errors?.map(e => e.message).join(', ')
    const message = `Failed to connect to ${error.request.url}`
    return reasons ? `${message}: ${reasons}` : message
  }
  if (error instanceof Error) return error.message
  return String(error)
}

async function run(): Promise<void> {
  try {
    const inputs: Inputs = {
      token: core.getInput('token'),
      repository: core.getInput('repository'),
      issueNumber: Number(core.getInput('issue-number')),
      commentAuthor: core.getInput('comment-author'),
      bodyIncludes: core.getInput('body-includes'),
      bodyRegex: core.getInput('body-regex'),
      direction: core.getInput('direction'),
      nth: Number(core.getInput('nth'))
    }
    core.debug(`Inputs: ${inspect(inputs)}`)

    const comment = await findComment(inputs)

    if (comment) {
      core.setOutput('comment-id', comment.id.toString())
      core.setOutput('comment-node-id', comment.node_id)
      core.setOutput('comment-body', comment.body)
      core.setOutput('comment-author', comment.user ? comment.user.login : '')
      core.setOutput('comment-created-at', comment.created_at)
    } else {
      core.setOutput('comment-id', '')
      core.setOutput('comment-node-id', '')
      core.setOutput('comment-body', '')
      core.setOutput('comment-author', '')
      core.setOutput('comment-created-at', '')
    }
  } catch (error) {
    core.debug(inspect(error))
    core.setFailed(getErrorMessage(error))
  }
}

run()
