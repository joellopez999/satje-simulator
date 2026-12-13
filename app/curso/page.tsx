'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Scale, KeyRound } from 'lucide-react'

function CursoForm() {
  const params = useSearchParams()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/curso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'No se pudo validar el código.')
        return
      }
      const next = params.get('next') || '/'
      window.location.replace(next.startsWith('/') && !next.startsWith('//') ? next : '/')
    } catch {
      setError('Error de conexión. Intente de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="code" className="block text-sm font-medium text-gray-700">Código del curso</label>
        <input
          id="code"
          name="code"
          autoFocus
          autoComplete="off"
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
          placeholder="Lo entrega su docente"
        />
      </div>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="w-full flex justify-center items-center gap-2 py-2 px-4 rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
      >
        <KeyRound className="h-4 w-4" />
        {loading ? 'Verificando...' : 'Entrar'}
      </button>
    </form>
  )
}

export default function CursoPage() {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Scale className="mx-auto h-12 w-12 text-blue-600" />
        <h2 className="mt-4 text-2xl font-bold text-gray-900">SATJE Simulador</h2>
        <p className="mt-2 text-sm text-gray-600">Ingrese el código del curso para continuar.</p>
      </div>
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md bg-white py-8 px-6 shadow sm:rounded-lg">
        <Suspense>
          <CursoForm />
        </Suspense>
      </div>
    </div>
  )
}
