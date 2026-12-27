import { homedir } from 'node:os';
import { join } from 'node:path';

/** Where Claude Code keeps skills, transcripts and memory. */
export const claudeHome = () => process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');

/** Where Agent Studio keeps its own state. Safe to delete at any time. */
export const studioHome = () => process.env.STUDIO_HOME || join(claudeHome(), 'agent-studio');
