import { useEffect } from 'react'
import { SubscriptionBillingPanel } from '../components/subscription/SubscriptionBillingPanel'
import { SubscriptionStatusBanner } from '../components/subscription/SubscriptionStatusBanner'
import {
  useCreateSubscriptionCheckout,
  useCurrentSubscription,
  useSubmitBankTransfer,
  useSubscriptionInvoices,
  useSubscriptionPayments,
  useSubscriptionPlans,
} from '../hooks/useSubscription'
import { getActiveTenantId } from '../services/authService'
import { notify } from '../utils/notify'
import { toUserFacingMessage } from '../utils/userFacingError'

export function SubscriptionPage() {
  const TENANT_ID = getActiveTenantId()

  const subscriptionQuery = useCurrentSubscription(TENANT_ID)
  const plansQuery = useSubscriptionPlans(TENANT_ID)
  const paymentsQuery = useSubscriptionPayments(TENANT_ID)
  const invoicesQuery = useSubscriptionInvoices(TENANT_ID)
  const bankTransferMutation = useSubmitBankTransfer(TENANT_ID)
  const checkoutMutation = useCreateSubscriptionCheckout(TENANT_ID)

  const isBusy =
    bankTransferMutation.isPending || checkoutMutation.isPending
  const subscription = subscriptionQuery.data
  const hasPlan = Boolean(subscription?.plan)

  useEffect(() => {
    if (!subscriptionQuery.error) return
    notify.error(
      toUserFacingMessage(
        subscriptionQuery.error,
        "Couldn't load subscription details.",
      ),
    )
  }, [subscriptionQuery.error])

  return (
    <main className="cp-page">
      {hasPlan || subscriptionQuery.isLoading ? (
        <div className="-mx-4 mb-4 overflow-hidden rounded-xl border border-border sm:-mx-6">
          <SubscriptionStatusBanner
            subscription={hasPlan ? subscription : undefined}
            isLoading={subscriptionQuery.isLoading}
          />
        </div>
      ) : null}
      <SubscriptionBillingPanel
        subscription={subscription}
        plans={plansQuery.data ?? []}
        payments={paymentsQuery.data ?? []}
        invoices={invoicesQuery.data ?? []}
        isBusy={isBusy}
        onSubmitBankTransfer={(input) => {
          bankTransferMutation.mutate(input, {
            onSuccess: (result) => {
              notify.success(
                `Bank transfer submitted (${result.payment.bankReference}). Invoice ${result.invoice.number} created — awaiting admin approval.`,
              )
            },
            onError: (err) => {
              notify.error(
                toUserFacingMessage(
                  err,
                  "Couldn't submit the bank transfer.",
                ),
              )
            },
          })
        }}
        onCreateCheckout={(planCode) => {
          checkoutMutation.mutate(
            {
              planCode,
              successUrl: `${window.location.origin}/?billing=success`,
              cancelUrl: `${window.location.origin}/?billing=cancel`,
            },
            {
              onSuccess: (result) => {
                notify.success(
                  `Checkout created (${result.checkoutId}). Open ${result.checkoutUrl} to complete payment (gateway stub).`,
                )
                window.open(result.checkoutUrl, '_blank', 'noopener,noreferrer')
              },
              onError: (err) => {
                notify.error(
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
