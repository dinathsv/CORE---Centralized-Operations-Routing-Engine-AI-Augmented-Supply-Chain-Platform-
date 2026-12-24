package com.core.inventory.stock;

import com.core.inventory.model.InventoryItem;
import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

/** A snapshot survives product renames and deletion. Deltas are signed. */
@Entity
@Table(name = "stock_movements")
public class StockMovement {
    public enum Type { OPENING, RECEIPT, ADJUSTMENT, RESERVATION, RELEASE, SHIPMENT, REMOVAL }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long itemId;
    private String sku;
    private String name;
    @Enumerated(EnumType.STRING)
    private Type type;
    private int quantityChange;
    private int reservedChange;
    private int onHand;
    private int reserved;
    private Long orderId;
    private String reference;
    private Instant createdAt;
    @Column(unique = true)
    private UUID receiptId;

    protected StockMovement() {}

    public static StockMovement count(InventoryItem item, Type type, int change) {
        return new StockMovement(item, type, change, 0, null, null, null);
    }

    StockMovement(InventoryItem item, Type type, int quantityChange, int reservedChange,
                  Long orderId, String reference, UUID receiptId) {
        this.itemId = item.getId();
        this.sku = item.getSku();
        this.name = item.getName();
        this.type = type;
        this.quantityChange = quantityChange;
        this.reservedChange = reservedChange;
        this.onHand = type == Type.REMOVAL ? 0 : item.getQuantity();
        this.reserved = item.getReserved();
        this.orderId = orderId;
        this.reference = reference;
        this.createdAt = Instant.now();
        this.receiptId = receiptId;
    }

    public Long getId() { return id; }
    public Long getItemId() { return itemId; }
    public String getSku() { return sku; }
    public String getName() { return name; }
    public Type getType() { return type; }
    public int getQuantityChange() { return quantityChange; }
    public int getReservedChange() { return reservedChange; }
    public int getOnHand() { return onHand; }
    public int getReserved() { return reserved; }
    public Long getOrderId() { return orderId; }
    public String getReference() { return reference; }
    public Instant getCreatedAt() { return createdAt; }
}
