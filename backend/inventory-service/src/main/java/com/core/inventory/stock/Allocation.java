package com.core.inventory.stock;

import jakarta.persistence.*;

/** Retain terminal decisions so late retries cannot reserve or dispatch twice. */
@Entity
@Table(name = "order_allocations")
class Allocation {
    enum State { RESERVED, RELEASED, SHIPPED }

    @Id
    Long orderId;
    Long itemId;
    int quantity;
    @Enumerated(EnumType.STRING)
    State state;
    @Version
    private Long version;

    protected Allocation() {}

    Allocation(long orderId, Long itemId, int quantity, State state) {
        this.orderId = orderId;
        this.itemId = itemId;
        this.quantity = quantity;
        this.state = state;
    }
}
