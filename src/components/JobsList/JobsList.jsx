import React, { useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { toast } from 'react-hot-toast'
import Spinner from '../Spinner/Spinner'
import Modal from '../Modal/Modal'
import JobsForm from './JobsForm'
import PaymentForm from '../Payments/PaymentForm'
import './JobsList.css'

export default function JobsList({ user }) {
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(false)

  const loadJobs = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase.from('jobs').select('id, created_at, band_id, job, amount, currency, work_status, expenses, exp_currency, payment_currency, payment_amount, bands(name)').eq('user_id', user?.id).order('created_at', { ascending: false })
      if (error) throw error
      setJobs(data || [])
    } catch (err) {
      console.error('Error loading jobs', err)
      toast.error('No fue posible cargar los trabajos')
    } finally {
      setLoading(false)
    }
  }, [user?.id])

  const [editing, setEditing] = useState(null)
  const [payingJob, setPayingJob] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [toDelete, setToDelete] = useState(null)
  const [filterBandId, setFilterBandId] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const filterRef = useRef(null)

  useEffect(() => { loadJobs() }, [loadJobs])

  useEffect(() => {
    function onDocClick(e) {
      if (filterRef.current && !filterRef.current.contains(e.target)) setFilterOpen(false)
    }
    document.addEventListener('click', onDocClick)
    return () => document.removeEventListener('click', onDocClick)
  }, [])

  function formatAmount(value, currency) {
    if (value === null || value === undefined || value === '') return '—'
    const v = value
    if (!currency) return `${v}`
    const c = String(currency).toLowerCase()
    if (c === 'usd') return `u$s ${v}`
    if (c === 'ar' || c === 'ars' || c === 'ars$') return `$ ${v}`
    if (c === 'eur' || c === 'euro') return `€ ${v}`
    return `${c.toUpperCase()} ${v}`
  }

  function mapStatus(status) {
    if (!status) return ''
    const s = String(status).toLowerCase()
    if (s === 'in_progress' || s === 'in-progress' || s === 'in progress') return 'En progreso'
    if (s === 'finish' || s === 'finished' || s === 'finalizado') return 'Finalizado'
    if (s === 'cancel' || s === 'cancelado') return 'Cancelado'
    return status
  }

  const uniqueBands = [...new Map(jobs.map(j => [j.band_id, j.bands?.name || `Band ${j.band_id}`])).values()].map(name => ({
    name,
    id: jobs.find(j => (j.bands?.name || `Band ${j.band_id}`) === name)?.band_id,
  }))

  function selectedBandName() {
    if (!filterBandId) return 'Todas las bandas'
    const band = uniqueBands.find(b => String(b.id) === String(filterBandId))
    return band?.name || 'Todas las bandas'
  }

  return (
    <div className="jobs-root">
      <div className="jobs-header">
        <h3>Trabajos</h3>
        <div className="jobs-count">{jobs.length}</div>
      </div>

      <div className="jobs-controls" style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
        <div className="jobs-filter" ref={filterRef}>
          <button
            type="button"
            className={`jobs-filter-select ${filterOpen ? 'open' : ''}`}
            onClick={() => setFilterOpen(s => !s)}
            aria-haspopup="listbox"
            aria-expanded={filterOpen}
          >
            <span>{selectedBandName()}</span>
            <span className="jobs-filter-chevron">▾</span>
          </button>
          {filterOpen && (
            <div className="jobs-filter-menu" role="listbox">
              <button
                type="button"
                role="option"
                aria-selected={filterBandId === ''}
                className={`jobs-filter-item ${filterBandId === '' ? 'selected' : ''}`}
                onClick={() => { setFilterBandId(''); setFilterOpen(false) }}
              >
                Todas las bandas
              </button>
              {uniqueBands.map(b => (
                <button
                  type="button"
                  role="option"
                  key={b.id}
                  aria-selected={String(filterBandId) === String(b.id)}
                  className={`jobs-filter-item ${String(filterBandId) === String(b.id) ? 'selected' : ''}`}
                  onClick={() => { setFilterBandId(b.id); setFilterOpen(false) }}
                >
                  {b.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {editing ? (
        <div className="jobs-editing">
          <h3>Editar trabajo</h3>
          <JobsForm SpinnerComponent={Spinner} initial={editing} onSaved={() => { setEditing(null); loadJobs() }} onCancel={() => setEditing(null)} user={user} />
        </div>
      ) : (
        <> 
          {loading ? (
            <div className="jobs-loading"><Spinner message="Cargando trabajos…" /></div>
          ) : jobs.length === 0 ? (
            <div className="jobs-empty">No hay trabajos</div>
          ) : (
            <ul className="jobs-list">
              {jobs.filter(j => !filterBandId || String(j.band_id) === String(filterBandId)).map((j) => (
                <li key={j.id} className="job-row">
                  <div className="job-main">
                    <div className="job-title">{j.job} <span className="job-status">{mapStatus(j.work_status)}</span></div>
                    <div className="job-meta">{j.bands?.name || `Band ID: ${j.band_id}`} · {j.created_at ? new Date(j.created_at).toLocaleDateString('es-ES') : '—'}</div>
                  </div>
                  <div className="job-right">
                    <div className="job-amount">{formatAmount(j.amount, j.currency)}</div>
                    <div className="job-payment">Pago: {formatAmount(j.payment_amount, j.payment_currency)}</div>
                    <div className="job-exp">Gastos: {formatAmount(j.expenses, j.exp_currency)}</div>
                    {/* deuda: si amount > payment_amount mostrar en rojo */}
                    {(() => {
                      const amt = Number(j.amount) || 0
                      const pay = Number(j.payment_amount) || 0
                      if (amt > pay) {
                        const diff = amt - pay
                        // si monedas coinciden use la moneda del trabajo, sino mostrar aviso
                        const debtLabel = formatAmount(diff, j.currency)
                        return <div className="job-debt">Deuda: {debtLabel}</div>
                      }
                      return null
                    })()}
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <button className="btn" onClick={() => setPayingJob(j)}>Pagar</button>
                      <button className="btn" onClick={() => setEditing(j)}>Editar</button>
                      <button className="btn danger" onClick={() => { setToDelete(j); setModalOpen(true) }}>Borrar</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <Modal open={modalOpen} title="Confirmar borrado" onCancel={() => { setModalOpen(false); setToDelete(null) }} onConfirm={async () => {
            if (!toDelete) return
            try {
              const { error } = await supabase.from('jobs').delete().eq('id', toDelete.id)
              if (error) throw error
              toast.success('Trabajo eliminado')
              setModalOpen(false)
              setToDelete(null)
              loadJobs()
            } catch (err) {
              console.error(err)
              toast.error('No fue posible eliminar el trabajo')
            }
          }} confirmLabel="Eliminar">
            <p>¿Deseas eliminar el trabajo <strong>{toDelete?.job}</strong> para la banda <strong>{toDelete?.bands?.name || toDelete?.band_id}</strong>?</p>
          </Modal>

          <Modal open={!!payingJob} title="Registrar Pago" showFooter={false} onCancel={() => setPayingJob(null)}>
            {payingJob && (
              <PaymentForm
                initial={{ job_id: payingJob.id, currency: payingJob.currency }}
                jobs={[payingJob]}
                onSaved={() => { setPayingJob(null); loadJobs() }}
                onCancel={() => setPayingJob(null)}
                user={user}
              />
            )}
          </Modal>
        </>
      )}
    </div>
  )
}
