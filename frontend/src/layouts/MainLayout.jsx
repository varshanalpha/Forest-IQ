import Header from '../components/layout/Header'

export default function MainLayout({ version, children }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <Header version={version} />
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-6 py-12">
        {children}
      </main>
    </div>
  )
}
