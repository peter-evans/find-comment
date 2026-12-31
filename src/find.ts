import * as github from '@actions/github'

export interface Inputs {
  token: string
  repository: string
  issueNumber: number
  commentAuthor: string
  bodyIncludes: string
  bodyRegex: string
  direction: string
  nth: number
}

export interface Comment {
  id: number
  node_id: string
  body?: string
  user: {
    login: string
  } | null
  created_at: string
}

function stringToRegex(s: string): RegExp {
  const m = s.match(/^(.)(.*?)\1([gimsuy]*)$/)
  if (m) return new RegExp(m[2], m[3])
  else return new RegExp(s)
}

async function fetchComments(inputs: Inputs): Promise<Comment[]> {
  const octokit = github.getOctokit(inputs.token)
  // If the connection drops partway through a reply, Octokit returns the text
  // that it has, not an error.
  octokit.hook.after('request', ({data, url}, {method}) => {
    if (method === 'GET' && typeof data === 'string') {
      throw new Error(`Failed to read the reply from ${url}`)
    }
  })
  const [owner, repo] = inputs.repository.split('/')
  return await octokit.paginate(octokit.rest.issues.listComments, {
    owner: owner,
    repo: repo,
    issue_number: inputs.issueNumber
  })
}

export function findCommentPredicate(
  inputs: Inputs,
  comment: Comment
): boolean {
  return (
    (inputs.commentAuthor && comment.user
      ? comment.user.login === inputs.commentAuthor
      : true) &&
    (inputs.bodyIncludes && comment.body
      ? comment.body.includes(inputs.bodyIncludes)
      : true) &&
    (inputs.bodyRegex && comment.body
      ? comment.body.match(stringToRegex(inputs.bodyRegex)) !== null
      : true)
  )
}

export function findMatchingComment(
  inputs: Inputs,
  comments: Comment[]
): Comment | undefined {
  if (inputs.direction == 'last') {
    comments.reverse()
  }
  const matchingComments = comments.filter(comment =>
    findCommentPredicate(inputs, comment)
  )
  const comment = matchingComments[inputs.nth]
  if (comment) {
    return comment
  }
  return undefined
}

export async function findComment(
  inputs: Inputs
): Promise<Comment | undefined> {
  const comments = await fetchComments(inputs)
  return findMatchingComment(inputs, comments)
}
