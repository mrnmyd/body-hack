/// <reference types="node" />
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import 'fake-indexeddb/auto'
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer'
import { afterEach } from 'vitest'

// jsdom's Blob can't be structured-cloned, so fake-indexeddb would store photos as empty
// objects. Node's Blob and File can, like a browser's.
globalThis.Blob = NodeBlob as unknown as typeof Blob
globalThis.File = NodeFile as unknown as typeof File

// Vitest globals are off, so Testing Library can't register its own cleanup.
afterEach(() => cleanup())
