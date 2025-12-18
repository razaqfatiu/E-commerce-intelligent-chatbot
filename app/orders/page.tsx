import React from "react";
import { listOrders } from "../../src/database";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const orders = await listOrders();

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f5f5f7",
        padding: 24
      }}
    >
      <div style={{ maxWidth: 1000, margin: "0 auto" }}>
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 16
          }}
        >
          <div>
            <h1 style={{ margin: 0 }}>Orders</h1>
            <p style={{ margin: 0, color: "#666", fontSize: 14 }}>
              All orders stored in PostgreSQL, sorted by newest first.
            </p>
          </div>
          <a href="/">
            <button
              type="button"
              style={{
                padding: "8px 14px",
                borderRadius: 999,
                border: "1px solid #ccc",
                background: "#fff",
                cursor: "pointer"
              }}
            >
              Back to Chat
            </button>
          </a>
        </header>
        <div
          style={{
            background: "#ffffff",
            borderRadius: 12,
            boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
            padding: 16
          }}
        >
          {orders.length === 0 ? (
            <p style={{ color: "#555" }}>No orders found yet.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  marginTop: 4,
                  fontSize: 14
                }}
              >
                <thead>
                  <tr style={{ background: "#f9fafb" }}>
                    <th
                      style={{
                        textAlign: "left",
                        borderBottom: "1px solid #e5e7eb",
                        padding: 8
                      }}
                    >
                      Created At
                    </th>
                    <th
                      style={{
                        textAlign: "left",
                        borderBottom: "1px solid #e5e7eb",
                        padding: 8
                      }}
                    >
                      Order ID
                    </th>
                    <th
                      style={{
                        textAlign: "left",
                        borderBottom: "1px solid #e5e7eb",
                        padding: 8
                      }}
                    >
                      Customer
                    </th>
                    <th
                      style={{
                        textAlign: "left",
                        borderBottom: "1px solid #e5e7eb",
                        padding: 8
                      }}
                    >
                      Total
                    </th>
                    <th
                      style={{
                        textAlign: "left",
                        borderBottom: "1px solid #e5e7eb",
                        padding: 8
                      }}
                    >
                      Items
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order, index) => (
                    <tr
                      key={order.id}
                      style={{
                        background: index % 2 === 0 ? "#ffffff" : "#f9fafb"
                      }}
                    >
                      <td
                        style={{
                          borderBottom: "1px solid #f3f4f6",
                          padding: 8,
                          whiteSpace: "nowrap"
                        }}
                      >
                        {new Date(order.createdAt).toLocaleString()}
                      </td>
                      <td
                        style={{
                          borderBottom: "1px solid #f3f4f6",
                          padding: 8,
                          fontFamily: "monospace",
                          fontSize: 12
                        }}
                      >
                        {order.id}
                      </td>
                      <td
                        style={{
                          borderBottom: "1px solid #f3f4f6",
                          padding: 8
                        }}
                      >
                        {order.customerName}
                        <div style={{ color: "#6b7280", fontSize: 12 }}>
                          {order.customerEmail}
                        </div>
                      </td>
                      <td
                        style={{
                          borderBottom: "1px solid #f3f4f6",
                          padding: 8
                        }}
                      >
                        {order.totalAmount.toFixed(2)} {order.currency}
                      </td>
                      <td
                        style={{
                          borderBottom: "1px solid #f3f4f6",
                          padding: 8
                        }}
                      >
                        {order.items.length}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
