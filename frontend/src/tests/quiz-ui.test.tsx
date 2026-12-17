import {expect,it,vi} from 'vitest'
import {render,screen} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {App} from '../app/App'
import {RepositoryProvider,createRepositories,type Repositories} from '../data/repositories'
import i18n from '../app/i18n'
function mount(repositories:Repositories=createRepositories()){return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}})}><RepositoryProvider repositories={repositories}><MemoryRouter initialEntries={['/quizzes/english']}><App/></MemoryRouter></RepositoryProvider></QueryClientProvider>)}
it('keeps production approval controls and never falls back to written quizzes',async()=>{
 await i18n.changeLanguage('en');mount()
 expect(await screen.findByRole('heading',{name:'Test Yourself'})).toBeInTheDocument()
 expect(await screen.findByText('There are not enough suitable sign references for this exercise. Choose another visual exercise.')).toBeInTheDocument()
 expect(screen.queryByRole('button',{name:'Start sign quiz'})).toBeNull()
 expect(screen.queryByText('Alphabetical ordering')).toBeNull()
})
it('uses injected content repositories and sanitizes unavailable-content behavior',async()=>{
 await i18n.changeLanguage('en');const repositories=createRepositories(),list=vi.fn(async()=>[]);mount({...repositories,alphabets:{list,letters:async()=>[],letter:async()=>null,mappings:async()=>[]}})
 await screen.findByRole('heading',{name:'Test Yourself'});expect(list).toHaveBeenCalled();expect(screen.queryByRole('button',{name:'Start sign quiz'})).toBeNull()
})
