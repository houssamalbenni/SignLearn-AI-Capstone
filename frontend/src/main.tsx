import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './app/i18n'
import './styles.css'
import './design-system.css'
import { App } from './app/App'
import { RepositoryProvider,createRepositories } from './data/repositories'
const repositories=createRepositories()
const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10000, gcTime: 300000, refetchOnWindowFocus: false } } })
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><QueryClientProvider client={client}><RepositoryProvider repositories={repositories}><BrowserRouter><App/></BrowserRouter></RepositoryProvider></QueryClientProvider></React.StrictMode>)
