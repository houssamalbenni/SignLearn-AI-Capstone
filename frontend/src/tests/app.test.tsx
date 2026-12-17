import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '../app/i18n'
import { App } from '../app/App'
import models from './fixtures/models.json'
import classes from './fixtures/classes.json'
import prediction from './fixtures/prediction.json'
import { ImagePreview } from '../features/recognition/ImagePreview'
import { ApiError } from '../services/client'
import { ErrorMessage } from '../components/ui/Common'

function mount(path='/') { const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0,refetchOnWindowFocus:false}}}); return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><App/></MemoryRouter></QueryClientProvider>) }
beforeEach(async () => {
  await i18n.changeLanguage('en')
  vi.stubGlobal('fetch',vi.fn(async (url:string) => new Response(JSON.stringify(url.endsWith('/models') ? models : url.endsWith('/classes') ? classes : url.endsWith('/ready') ? {status:'ready',device:'cpu'} : {status:'ok'}))))
})
it('renders the real application shell and navigates', async () => {
  mount()
  expect(await screen.findByRole('heading',{level:1})).toHaveTextContent('A little practice.')
  fireEvent.click(screen.getAllByRole('link',{name:'Recognition lab'})[0]!)
  expect(await screen.findByRole('heading',{name:'An image. A closer look.'})).toBeInTheDocument()
})
it('switches English/Arabic direction and persists only the language', async () => {
  mount()
  await screen.findByRole('heading',{level:1})
  fireEvent.click(screen.getByRole('button',{name:/^Interface language:/}))
  await waitFor(() => expect(document.documentElement.dir).toBe('rtl'))
  expect(document.documentElement.lang).toBe('ar')
  expect(localStorage.getItem('signlearn.language')).toBe('ar')
  fireEvent.click(screen.getByRole('button',{name:/^لغة الواجهة:/}))
  await waitFor(() => expect(document.documentElement.dir).toBe('ltr'))
})
it('displays all dynamic class names and filters without translating them', async () => {
  mount('/classes')
  expect(await screen.findByRole('heading',{name:'ain'})).toBeInTheDocument()
  expect(screen.getAllByRole('article')).toHaveLength(32)
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'00'}})
  expect(screen.getAllByRole('article')).toHaveLength(1)
  expect(screen.getByRole('heading',{name:'ain'})).toBeInTheDocument()
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'yaa'}})
  expect(screen.getAllByRole('article')).toHaveLength(1)
  expect(screen.getByRole('heading',{name:'yaa'})).toBeInTheDocument()
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'not_a_class'}})
  expect(screen.getByText('No classes match your search.')).toBeInTheDocument()
})
it('shows unavailable connection rather than healthy cached state', async () => {
  vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new TypeError('offline')))
  mount('/status')
  expect(await screen.findByText('Unreachable')).toBeInTheDocument()
  expect(screen.queryByText('Connected')).not.toBeInTheDocument()
})
it('distinguishes a reachable backend from a model not ready', async () => {
  vi.stubGlobal('fetch',vi.fn(async (url:string) => url.endsWith('/ready') ? new Response(JSON.stringify({error:{code:'model_not_ready'}}),{status:503}) : new Response(JSON.stringify(url.endsWith('/models') ? models : {status:'ok'}))))
  mount('/status')
  expect(await screen.findByText('Connected')).toBeInTheDocument()
  expect(await screen.findByText('Not ready')).toBeInTheDocument()
})
it('offers image input and rejects an oversize file before upload', async () => {
  mount('/recognition')
  await screen.findByLabelText('Select image')
  const input=screen.getByLabelText('Select image')
  fireEvent.change(input,{target:{files:[new File([new Uint8Array(2097153)],'large.png')]}})
  expect(await screen.findByText('Choose a file no larger than 2 MiB.')).toBeInTheDocument()
})
it('displays invalid image feedback', async () => {
  mount('/recognition')
  await screen.findByLabelText('Select image')
  const file=new File(['invalid'],'bad.png')
  Object.defineProperty(file,'arrayBuffer',{value:async () => new ArrayBuffer(12)})
  fireEvent.change(screen.getByLabelText('Select image'),{target:{files:[file]}})
  expect(await screen.findByText('This image could not be read. Choose a valid JPEG or PNG.')).toBeInTheDocument()
})
it('places actual-response boxes in percentage coordinates', () => {
  const result=prediction as import('../types/api').Prediction
  const view=render(<ImagePreview image={{file:new File([],'x'),url:'blob:x',width:640,height:541}} result={{...result,detections:[...result.detections,...result.detections]}}/>)
  const boxes=view.getAllByTestId('detection-box')
  expect(boxes).toHaveLength(2)
  expect(Number.parseFloat(boxes[0]!.style.left)).toBeCloseTo(prediction.detections[0]!.boundingBox[0]!/640*100)
})
it('translates documented error statuses', async () => {
  const view=render(<ErrorMessage error={new ApiError('capacity_exhausted',429)}/>)
  expect(screen.getByRole('alert')).toHaveTextContent('server is busy')
  await act(() => i18n.changeLanguage('ar'))
  expect(view.getByRole('alert')).toHaveTextContent('خادم التعرّف مشغول')
})
