import { useState } from 'react'
import { SubscriptionBillingPanel } from '../components/subscription/SubscriptionBillingPanel'
import {
  useCreateSubscriptionCheckout,
  useCurrentSubscription,
  useSubmitBankTransfer,
  useSubscriptionInvoices,
  useSubscriptionPayments,
  useSubscriptionPlans,
} from '../hooks/useSubscription'
import { getActiveTenantId } from '../services/authService'
import { toUserFacingMessage } from '../utils/userFacingError'

export function SubscriptionPage() {
  const TENANT_ID = getActiveTenantId()
  const [statusMessage, setStatusMessage] = useState('')
  const [error, setError] = useState('')

  const subscriptionQuery = useCurrentSubscription(TENANT_ID)
  const plansQuery = useSubscriptionPlans(TENANT_ID)
  const paymentsQuery = useSubscriptionPayments(TENANT_ID)
  const invoicesQuery = useSubscriptionInvoices(TENANT_ID)
  const bankTransferMutation = useSubmitBankTransfer(TENANT_ID)
  const checkoutMutation = useCreateSubscriptionCheckout(TENANT_ID)

  const isBusy =
    bankTransferMutation.isPending || checkoutMutation.isPending

  return (
    <main className="cp-page">
      <SubscriptionBillingPanel
        subscription={subscriptionQuery.data}
        plans={plansQuery.data ?? []}
        payments={paymentsQuery.data ?? []}
        invoices={invoicesQuery.data ?? []}
        isBusy={isBusy}
        errorMessage={
          error ||
          (subscriptionQuery.error
            ? toUserFacingMessage(
                subscriptionQuery.error,
                "Couldn't load subscription details.",
              )
            : undefined)
        }
        statusMessage={statusMessage}
        onSubmitBankTransfer={(input) => {
          setError('')
          setStatusMessage('')
          bankTransferMutation.mutate(input, {
            onSuccess: (result) => {
              setStatusMessage(
                `Bank transfer submitted (${result.payment.bankReference}). Invoice ${result.invoice.number} created — awaiting admin approval.`,
              )
            },
            onError: (err) => {
              setError(
                toUserFacingMessage(
                  err,
                  "Couldn't submit the bank transfer.",
                ),
              )
            },
          })
        }}
        onCreateCheckout={(planCode) => {
          setError('')
          setStatusMessage('')
          checkoutMutation.mutate(
            {
              planCode,
              successUrl: `${window.location.origin}/?billing=success`,
              cancelUrl: `${window.location.origin}/?billing=cancel`,
            },
            {
              onSuccess: (result) => {
                setStatusMessage(
                  `Checkout created (${result.checkoutId}). Open ${result.checkoutUrl} to complete payment (gateway stub).`,
                )
                window.open(result.checkoutUrl, '_blank', 'noopener,noreferrer')
              },
              onError: (err) => {
                setError(
                  toUserFacingMessage(err, "Couldn't start checkout."),
                )
              },
            },
          )
        }}
      />
    </main>
  )
}
